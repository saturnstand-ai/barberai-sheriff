#!/bin/bash

# AI Barber Bot - скрипт запуска для Linux/macOS

set -e

echo "🤖 AI Barber Bot - Запуск..."

# Проверка Python
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 не найден. Установите Python 3.10+"
    exit 1
fi

# Проверка виртуального окружения
if [ ! -d ".venv" ]; then
    echo "📦 Создание виртуального окружения..."
    python3 -m venv .venv
fi

# Активация окружения
echo "🔌 Активация виртуального окружения..."
source .venv/bin/activate

# Установка/обновление зависимостей
echo "📚 Установка зависимостей..."
pip install -q --upgrade pip
pip install -q -r requirements.txt

# Проверка .env файла
if [ ! -f ".env" ]; then
    echo "⚠️  Файл .env не найден!"
    if [ -f ".env.example" ]; then
        echo "📝 Копирование .env.example в .env..."
        cp .env.example .env
        echo "❗ Пожалуйста, отредактируйте .env файл и укажите TELEGRAM_TOKEN"
        exit 1
    else
        echo "❌ Файл .env.example не найден. Создайте .env вручную."
        exit 1
    fi
fi

# Создание необходимых директорий
mkdir -p db logs

echo "✅ Все готово!"
echo "🚀 Запуск бота..."
echo ""

# Запуск бота
python3 main.py

