# Parking AI

Рефакторинг исходного проекта с сохранением текущей логики:
- FastAPI backend
- SQLite база данных
- YOLO-детекция занятости парковочных мест
- пользовательская карта
- админ-панель с редактором зон

## Структура

```text
parking_ai_refactored/
├── app/
│   ├── core/
│   │   └── config.py
│   ├── routers/
│   │   ├── admin_auth.py
│   │   ├── api.py
│   │   ├── pages.py
│   │   └── proxy.py
│   ├── services/
│   │   ├── bootstrap.py
│   │   ├── detection.py
│   │   └── hls.py
│   ├── static/
│   │   ├── css/
│   │   │   ├── admin.css
│   │   │   ├── common.css
│   │   │   └── user.css
│   │   └── js/
│   │       ├── admin.js
│   │       ├── shared.js
│   │       └── user.js
│   ├── templates/
│   │   ├── admin.html
│   │   └── user.html
│   ├── db.py
│   ├── deps.py
│   ├── main.py
│   ├── models.py
│   ├── schemas.py
│   └── state.py
├── requirements.txt
├── run.py
└── README.md
```

## Запуск

```bash
pip install -r requirements.txt
python run.py
```

## Что исправлено

- исправлена точка входа `run.py`
- проект разбит на модули
- HTML/CSS/JS вынесены из Python-кода
- добавлено корректное создание и закрытие `httpx.AsyncClient`
- модель YOLO инициализируется лениво при первом запросе детекции
- дизайн публичной страницы и админки приведён к более чистому и поддерживаемому виду
