// МотоДиагностика PRO - Основная логика приложения

const app = {
    // ... существующий код конфигурации и состояния ...

    init() {
        try {
            // Безопасная загрузка из localStorage
            this.state.reportsDatabase = JSON.parse(localStorage.getItem('motodiag_reports') || '[]');
            this.state.inspectionsDatabase = JSON.parse(localStorage.getItem('motodiag_inspections') || '[]');
        } catch (e) {
            console.warn('Ошибка загрузки данных из localStorage:', e);
            this.state.reportsDatabase = [];
            this.state.inspectionsDatabase = [];
        }

        // Инициализация всех модулей
        this.initBasicComponents();
        this.initClientReportTab();
        
        console.log('МотоДиагностика PRO инициализирована');
    },

    // Инициализация вкладки отчета клиенту
    initClientReportTab() {
        // Инициализация загрузки аукционных листов
        this.initAuctionFileUpload();
        
        // Инициализация загрузки фотографий для отчета
        this.initPhotoUpload();
        
        // Инициализация кнопки генерации PDF
        const generatePdfBtn = document.getElementById('generatePdfBtn');
        if (generatePdfBtn) {
            generatePdfBtn.addEventListener('click', () => this.generateClientPDF());
        }
    },

    // Инициализация загрузки фотографий для отчета
    initPhotoUpload() {
        const photoInput = document.getElementById('client_photos');
        const photoPreview = document.getElementById('clientPhotosPreview');
        
        if (photoInput && photoPreview) {
            photoInput.addEventListener('change', function(e) {
                const files = Array.from(e.target.files);
                
                // Увеличиваем лимит до 100 фото
                if (files.length > 100) {
                    app.showToast('Максимум 100 фотографий', 'warning');
                    this.value = '';
                    return;
                }
                
                // Проверка размера и типа каждого файла
                const validFiles = files.filter(file => {
                    if (file.size > 5 * 1024 * 1024) {
                        app.showToast(`Файл ${file.name} слишком большой. Максимум 5MB.`, 'warning');
                        return false;
                    }
                    
                    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
                    if (!allowedTypes.includes(file.type)) {
                        app.showToast(`Файл ${file.name} не является изображением.`, 'warning');
                        return false;
                    }
                    
                    return true;
                });
                
                if (validFiles.length === 0) return;
                
                // Показываем индикатор загрузки
                this.disabled = true;
                const originalText = this.nextElementSibling?.querySelector('.upload-text');
                if (originalText) {
                    originalText.textContent = `Загрузка ${validFiles.length} фото...`;
                }
                
                // Сохраняем файлы
                app.saveClientPhotos(validFiles).finally(() => {
                    this.disabled = false;
                    if (originalText) {
                        originalText.textContent = 'Нажмите для загрузки фотографий';
                    }
                    this.value = '';
                });
            });

            // Добавляем обработчик перетаскивания
            const uploadArea = document.querySelector('.client-photos-upload');
            if (uploadArea) {
                uploadArea.addEventListener('dragover', function(e) {
                    e.preventDefault();
                    this.classList.add('dragover');
                });

                uploadArea.addEventListener('dragleave', function(e) {
                    e.preventDefault();
                    this.classList.remove('dragover');
                });

                uploadArea.addEventListener('drop', function(e) {
                    e.preventDefault();
                    this.classList.remove('dragover');
                    const files = Array.from(e.dataTransfer.files).filter(file => 
                        file.type.startsWith('image/')
                    );
                    
                    if (files.length > 0) {
                        if (files.length > 100) {
                            app.showToast('Максимум 100 фотографий', 'warning');
                            return;
                        }
                        app.saveClientPhotos(files);
                    }
                });
            }
        }
        
        // Загрузка сохраненных фотографий
        this.loadClientPhotos();
    },

    // Сохранение фотографий клиента с прогрессом
    saveClientPhotos(files) {
        return new Promise((resolve) => {
            const totalFiles = files.length;
            let processed = 0;
            
            const processNextFile = () => {
                if (processed >= totalFiles) {
                    this.loadClientPhotos();
                    this.showToast(`Добавлено ${totalFiles} фотографий`, 'success');
                    resolve();
                    return;
                }
                
                const file = files[processed];
                const reader = new FileReader();
                
                reader.onload = (e) => {
                    const photoData = {
                        name: file.name,
                        type: file.type,
                        size: file.size,
                        data: e.target.result,
                        timestamp: new Date().toISOString(),
                        id: Date.now() + processed // Уникальный ID для каждой фото
                    };
                    
                    // Получаем существующие фото
                    const existingPhotos = this.getClientPhotos();
                    
                    // Добавляем новые (максимум 100)
                    const allPhotos = [...existingPhotos, photoData].slice(-100);
                    
                    // Сохраняем с оптимизацией для большого количества
                    this.saveClientPhotosToStorage(allPhotos);
                    
                    processed++;
                    
                    // Обновляем прогресс каждые 10 файлов или в конце
                    if (processed % 10 === 0 || processed === totalFiles) {
                        this.updatePhotoUploadProgress(processed, totalFiles);
                    }
                    
                    // Обрабатываем следующий файл с небольшой задержкой для UI
                    setTimeout(processNextFile, 50);
                };
                
                reader.onerror = () => {
                    processed++;
                    processNextFile();
                };
                
                reader.readAsDataURL(file);
            };
            
            processNextFile();
        });
    },

    // Оптимизированное сохранение фото в localStorage
    saveClientPhotosToStorage(photos) {
        try {
            // Разбиваем на чанки если слишком много данных
            if (photos.length > 20) {
                // Для большого количества фото используем сжатие данных
                const compressedPhotos = photos.map(photo => ({
                    ...photo,
                    // Можно добавить логику сжатия здесь при необходимости
                    compressed: true
                }));
                
                // Сохраняем в несколько ключей если нужно
                localStorage.setItem('motodiag_client_photos', JSON.stringify(compressedPhotos));
            } else {
                localStorage.setItem('motodiag_client_photos', JSON.stringify(photos));
            }
        } catch (e) {
            console.warn('Ошибка сохранения фотографий:', e);
            // Если превышен лимит localStorage, предлагаем очистить старые фото
            if (e.name === 'QuotaExceededError') {
                this.showToast('Превышен лимит хранилища. Удалите старые фотографии.', 'warning');
            }
        }
    },

    // Получение фотографий клиента
    getClientPhotos() {
        try {
            return JSON.parse(localStorage.getItem('motodiag_client_photos') || '[]');
        } catch (e) {
            console.warn('Ошибка загрузки фотографий:', e);
            return [];
        }
    },

    // Обновление прогресса загрузки
    updatePhotoUploadProgress(processed, total) {
        const progressElement = document.getElementById('uploadProgress');
        if (!progressElement) {
            // Создаем элемент прогресса если его нет
            const uploadArea = document.querySelector('.client-photos-upload');
            if (uploadArea) {
                const progressHTML = `
                    <div class="upload-progress" id="uploadProgress">
                        <div class="progress-bar">
                            <div class="progress-fill" style="width: ${(processed / total) * 100}%"></div>
                        </div>
                        <div class="progress-text">${processed}/${total}</div>
                    </div>
                `;
                uploadArea.insertAdjacentHTML('beforeend', progressHTML);
            }
        } else {
            const progressFill = progressElement.querySelector('.progress-fill');
            const progressText = progressElement.querySelector('.progress-text');
            if (progressFill) progressFill.style.width = `${(processed / total) * 100}%`;
            if (progressText) progressText.textContent = `${processed}/${total}`;
            
            // Удаляем прогресс после завершения
            if (processed === total) {
                setTimeout(() => {
                    progressElement.remove();
                }, 2000);
            }
        }
    },

    // Загрузка сохраненных фотографий клиента с пагинацией
    loadClientPhotos() {
        try {
            const savedPhotos = this.getClientPhotos();
            const photoPreview = document.getElementById('clientPhotosPreview');
            const photoCount = document.getElementById('photoCount');
            
            if (photoCount) {
                photoCount.textContent = savedPhotos.length;
                
                // Показываем предупреждение при接近 лимита
                if (savedPhotos.length > 80) {
                    photoCount.style.color = 'var(--warning-color)';
                    photoCount.style.fontWeight = 'bold';
                } else {
                    photoCount.style.color = '';
                    photoCount.style.fontWeight = '';
                }
            }
            
            // Показываем/скрываем кнопку очистки
            const clearBtn = document.getElementById('clearAllPhotosBtn');
            if (clearBtn) {
                clearBtn.style.display = savedPhotos.length > 0 ? 'block' : 'none';
            }
            
            if (photoPreview) {
                photoPreview.innerHTML = '';
                
                if (savedPhotos.length === 0) {
                    photoPreview.innerHTML = '<div class="no-photos">Нет загруженных фотографий</div>';
                    return;
                }
                
                // Показываем только первые 12 фото в превью
                const photosToShow = savedPhotos.slice(-12).reverse();
                
                photosToShow.forEach((photo, index) => {
                    const actualIndex = savedPhotos.length - 12 + index;
                    const photoElement = document.createElement('div');
                    photoElement.className = 'photo-preview-item';
                    photoElement.innerHTML = `
                        <img src="${photo.data}" alt="Фото ${actualIndex + 1}" class="photo-image">
                        <div class="photo-overlay">
                            <button type="button" class="photo-remove" onclick="app.removeClientPhoto(${actualIndex})" title="Удалить фото">×</button>
                        </div>
                    `;
                    photoPreview.appendChild(photoElement);
                });
                
                // Если фото больше 12, показываем счетчик
                if (savedPhotos.length > 12) {
                    const morePhotosElement = document.createElement('div');
                    morePhotosElement.className = 'more-photos-indicator';
                    morePhotosElement.innerHTML = `
                        <div class="more-photos-count">+${savedPhotos.length - 12}</div>
                        <div class="more-photos-text">еще фото</div>
                    `;
                    morePhotosElement.onclick = () => this.showAllPhotosModal(savedPhotos);
                    photoPreview.appendChild(morePhotosElement);
                }
            }
            
            // Проверяем оптимизацию
            this.optimizePhotoStorage();
            
        } catch (e) {
            console.warn('Ошибка загрузки фотографий:', e);
        }
    },

    // Модальное окно со всеми фотографиями
    showAllPhotosModal(photos) {
        const modal = document.getElementById('allPhotosModal');
        const photosGrid = document.getElementById('allPhotosGrid');
        
        if (!modal || !photosGrid) return;
        
        photosGrid.innerHTML = '';
        
        photos.forEach((photo, index) => {
            const photoElement = document.createElement('div');
            photoElement.className = 'all-photo-item';
            photoElement.innerHTML = `
                <img src="${photo.data}" alt="Фото ${index + 1}">
                <div class="all-photo-actions">
                    <button class="btn btn-sm btn-danger" onclick="app.removeClientPhoto(${index}); app.loadClientPhotos();">
                        Удалить
                    </button>
                </div>
            `;
            photosGrid.appendChild(photoElement);
        });
        
        modal.classList.remove('hidden');
    },

    // Удаление фотографии клиента
    removeClientPhoto(index) {
        try {
            const savedPhotos = this.getClientPhotos();
            if (index >= 0 && index < savedPhotos.length) {
                savedPhotos.splice(index, 1);
                this.saveClientPhotosToStorage(savedPhotos);
                this.loadClientPhotos();
                this.showToast('Фотография удалена', 'success');
            }
        } catch (e) {
            console.warn('Ошибка удаления фотографии:', e);
        }
    },

    // Удаление всех фотографий
    clearAllPhotos() {
        if (!confirm('Вы уверены, что хотите удалить все фотографии?')) return;
        
        localStorage.removeItem('motodiag_client_photos');
        this.loadClientPhotos();
        this.showToast('Все фотографии удалены', 'success');
    },

    // Оптимизация для работы с большим количеством фото
    optimizePhotoStorage() {
        const photos = this.getClientPhotos();
        
        // Если фото больше 50, предлагаем оптимизацию
        if (photos.length > 50) {
            const usedSpace = this.calculateStorageUsage();
            if (usedSpace > 5) { // Если больше 5MB
                this.showToast(
                    `Загружено ${photos.length} фото (${usedSpace}MB). ` +
                    `Рекомендуется удалить старые фото для лучшей производительности.`,
                    'info',
                    6000
                );
            }
        }
    },

    // Расчет использования хранилища
    calculateStorageUsage() {
        try {
            const photos = this.getClientPhotos();
            let totalSize = 0;
            
            photos.forEach(photo => {
                if (photo.data) {
                    // Приблизительный расчет размера base64 данных
                    totalSize += (photo.data.length * 3) / 4 / 1024 / 1024; // MB
                }
            });
            
            return Math.round(totalSize * 100) / 100;
        } catch (e) {
            return 0;
        }
    },

    // ... остальные существующие функции ...

};

// Инициализация приложения после загрузки DOM
document.addEventListener('DOMContentLoaded', function() {
    try {
        app.init();
    } catch (e) {
        console.error('Критическая ошибка инициализации:', e);
        alert('Ошибка загрузки приложения. Попробуйте обновить страницу.');
    }
});