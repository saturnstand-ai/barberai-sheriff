/**
 * Компонент просмотра политики обработки персональных данных
 * Только для чтения, без кнопки "Принять"
 */

interface PrivacyPolicyProps {
  onClose: () => void;
}

export function PrivacyPolicy({ onClose }: PrivacyPolicyProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-sheriff-bg-elevated rounded-2xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden border border-sheriff-border">
        {/* Header */}
        <div className="px-6 py-4 border-b border-sheriff-border flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white">
              Политика обработки персональных данных
            </h2>
            <p className="text-sm text-sheriff-muted mt-1">
              Sheriff AI (Mini App / Telegram-бот)
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-sheriff-muted hover:text-white transition-colors rounded-full hover:bg-white/10"
            aria-label="Закрыть"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-4 text-sm text-sheriff-text-secondary leading-relaxed">
          <section className="mb-4">
            <h3 className="font-semibold text-white mb-2">Кто мы</h3>
            <p>
              <strong className="text-white">Оператор персональных данных:</strong> ИП Мостафа Даниел Мохамед<br />
              <strong className="text-white">Контактный email:</strong> sheriffbarbershop@yandex.ru
            </p>
          </section>

          <section className="mb-4">
            <h3 className="font-semibold text-white mb-2">Что делает сервис</h3>
            <p>
              Sheriff AI помогает подобрать вариант причёски с использованием технологий искусственного интеллекта. 
              Пользователь загружает фотографию, сервис обрабатывает изображение и генерирует визуальный результат 
              (примерку), который отображается пользователю.
            </p>
          </section>

          <section className="mb-4">
            <h3 className="font-semibold text-white mb-2">Какие данные мы обрабатываем</h3>
            <p className="mb-2">Мы можем обрабатывать следующие данные:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>данные Telegram: user_id, chat_id, имя/username (если указаны), язык и технические параметры, initData Mini App;</li>
              <li>фотографии, загружаемые пользователем для примерки;</li>
              <li>сгенерированные изображения (результат обработки);</li>
              <li>технические данные: IP-адрес, дата и время запросов, служебные логи ошибок и безопасности (без хранения секретных данных).</li>
            </ul>
          </section>

          <section className="mb-4">
            <h3 className="font-semibold text-white mb-2">Цели обработки персональных данных</h3>
            <p className="mb-2">Персональные данные обрабатываются для:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>предоставления функции подбора причёски (загрузка фото → обработка → показ результата);</li>
              <li>авторизации пользователя в Mini App;</li>
              <li>обеспечения стабильной работы сервиса, диагностики ошибок и защиты от злоупотреблений.</li>
            </ul>
          </section>

          <section className="mb-4">
            <h3 className="font-semibold text-white mb-2">Хранение данных и сроки обработки</h3>
            <p className="mb-2">
              <strong className="text-white">Фотографии пользователей и сгенерированные результаты не сохраняются в постоянную базу данных сервиса.</strong>
            </p>
            <p className="mb-2">
              Изображения могут временно находиться в оперативной памяти или во временных файлах только на период обработки 
              и передачи результата.
            </p>
            <p className="mb-2">
              После завершения обработки данные автоматически удаляются.
            </p>
            <p>
              В логах сохраняется только техническая информация (время запроса, код ответа), без хранения изображений.
            </p>
          </section>

          <section className="mb-4">
            <h3 className="font-semibold text-white mb-2">Передача данных третьим лицам (ИИ-провайдер)</h3>
            <p className="mb-2">
              Для генерации результата используется <strong className="text-white">Google Gemini API (платный тариф)</strong>.
            </p>
            <p className="mb-2">Особенности обработки:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>при использовании платных сервисов Google не использует загружаемые данные для обучения или улучшения моделей;</li>
              <li>данные могут временно логироваться Google исключительно для обеспечения безопасности и соблюдения юридических требований;</li>
              <li>обработка может происходить на серверах Google в странах их присутствия.</li>
            </ul>
          </section>

          <section className="mb-4">
            <h3 className="font-semibold text-white mb-2">Права пользователя</h3>
            <p className="mb-2">Пользователь имеет право:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>отозвать согласие и прекратить использование сервиса;</li>
              <li>запросить информацию о факте обработки персональных данных (в пределах реально хранимых данных);</li>
              <li>запросить удаление технических данных, если это не противоречит требованиям безопасности и законодательства.</li>
            </ul>
          </section>

          <section className="mb-4">
            <h3 className="font-semibold text-white mb-2">Меры защиты данных</h3>
            <p>
              Мы применяем технические и организационные меры защиты: доступ к серверу ограничен, секретные ключи хранятся 
              только на сервере, персональные данные и изображения не публикуются и не передаются третьим лицам, кроме 
              указанных в настоящей политике.
            </p>
          </section>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-sheriff-border">
          <button
            onClick={onClose}
            className="w-full py-3 px-4 rounded-xl font-semibold bg-sheriff-accent text-black hover:bg-sheriff-accent/90 transition-all"
          >
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}
