# dekovert

Локальный одностраничный веб-сервис для конвертации файлов (изображения PNG/JPG/WebP/ICO, PDF, DOCX, PPTX, TXT/MD/HTML/CSV/JSON) и упаковки/распаковки ZIP. Работает полностью в браузере без бэкенда.

## Структура проекта

```text
dekovert/
├── index.html          # Разметка приложения
├── css/
│   └── styles.css      # Стили (тёмная и светлая темы)
├── js/
│   └── app.js          # Логика конвертации, ZIP, PDF, DOCX, PPTX
├── assets/
│   ├── logo.svg        # Векторный логотип (используется в шапке и favicon)
│   └── logo-icon.jpg   # Готовая растровое изображение иконки dv
└── .vscode/
    └── settings.json   # Базовые настройки для VS Code
```

## Как открыть и запустить в VS Code

1. Распакуйте архив `dekovert.zip`.
2. Откройте VS Code → **File → Open Folder...** → выберите папку `dekovert`.
3. Для запуска можете просто дважды кликнуть `index.html` в проводнике, либо использовать расширение **Live Server** (правый клик по `index.html` → **Open with Live Server**).

## Как заменить логотип

- **Самый простой способ**: замените файл `assets/logo.svg` своим SVG-файлом с тем же именем.
- **Если хотите поставить PNG/JPG**: положите файл, например `assets/my-logo.png`, и в `index.html` замените:
  ```html
  <img src="assets/logo.svg" alt="dekovert" class="brand-logo" />
  ```
  на:
  ```html
  <img src="assets/my-logo.png" alt="dekovert" class="brand-logo" />
  ```
