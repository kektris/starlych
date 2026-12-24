import { useState, useEffect, useRef, useCallback } from "react";

// ============================================================
// ⚙️ НАСТРОЙКИ — ИЗМЕНИТЕ ЭТИ ПЕРЕМЕННЫЕ ПОД СЕБЯ
// ============================================================

/**
 * URL вашего Lychee-сервера (без слеша на конце)
 * Замените 'https://example.com' на реальный адрес вашего сервера
 */
const SERVER_URL = "https://example.com";

/**
 * ID публичного альбома в Lychee
 * Оставьте пустым, чтобы загружать все фото
 */
const ALBUM_ID = "";

/**
 * Прямые ссылки на фото (альтернативный способ)
 * Если не хотите использовать API Lychee, укажите URL фото напрямую:
 * ['https://example.com/photo1.jpg', 'https://example.com/photo2.jpg']
 */
const DIRECT_PHOTO_URLS: string[] = [
  // "https://example.com/uploads/big/photo1.jpg",
  // "https://example.com/uploads/big/photo2.jpg",
  // "https://example.com/uploads/big/photo3.jpg",
];

/**
 * Интервал смены слайдов в миллисекундах (по умолчанию 8 секунд)
 */
const SLIDE_INTERVAL = 8000;

// ============================================================
// ТИПЫ
// ============================================================

interface SlideState {
  url: string;
  loaded: boolean;
}

// ============================================================
// УТИЛИТЫ
// ============================================================

function generateDemoPhotos(): string[] {
  const urls: string[] = [];
  for (let i = 1; i <= 12; i++) {
    urls.push(`https://picsum.photos/640/1136?random=${i + Date.now() % 1000}`);
  }
  return urls;
}

async function loadPhotosFromLychee(): Promise<string[]> {
  // Если указаны прямые ссылки — используем их
  if (DIRECT_PHOTO_URLS.length > 0) {
    return DIRECT_PHOTO_URLS;
  }

  try {
    let body = "";

    if (ALBUM_ID) {
      body = `function=Album::get&albumID=${ALBUM_ID}`;
    } else {
      body = "function=Album::get&albumID=0";
    }

    const response = await fetch(`${SERVER_URL}/api.php`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    const data = await response.json();

    if (data && data.photos) {
      const photoList = Object.values(data.photos) as Array<{
        url?: string;
        id?: string;
      }>;
      return photoList.map((photo) => {
        if (photo.url) {
          return `${SERVER_URL}/uploads/big/${photo.url}`;
        }
        return `${SERVER_URL}/uploads/big/${photo.id}.jpg`;
      });
    }

    throw new Error("Нет фото в ответе сервера");
  } catch (error) {
    console.warn("Не удалось загрузить с сервера, используем демо:", error);
    return generateDemoPhotos();
  }
}

// ============================================================
// КОМПОНЕНТ
// ============================================================

export default function App() {
  const [photos, setPhotos] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isScreenOff, setIsScreenOff] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [statusText, setStatusText] = useState("");
  const [statusError, setStatusError] = useState(false);

  const slideTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const controlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // ---- Предотвращение автовыключения экрана ----
  const requestWakeLock = useCallback(async () => {
    // Метод 1: Wake Lock API
    if ("wakeLock" in navigator) {
      try {
        wakeLockRef.current = await navigator.wakeLock.request("screen");
      } catch {
        // Wake Lock не поддерживается
      }
    }

    // Метод 2: Скрытое видео для iOS
    if (videoRef.current) {
      try {
        await videoRef.current.play();
      } catch {
        // Видео не может воспроизводиться
      }
    }
  }, []);

  // ---- Загрузка фото ----
  useEffect(() => {
    async function load() {
      setIsLoading(true);
      setStatusText("Подключение к серверу...");
      const loadedPhotos = await loadPhotosFromLychee();
      setPhotos(loadedPhotos);
      setStatusText(`Загружено ${loadedPhotos.length} фото`);
      setStatusError(false);
      setIsLoading(false);
    }
    load();
  }, []);

  // ---- Запуск wake lock ----
  useEffect(() => {
    requestWakeLock();

    // Периодический "тик" для iOS Safari
    const tickInterval = setInterval(() => {
      if (!isScreenOff) {
        window.scrollTo(0, 0);
      }
    }, 30000);

    // Обработка возврата на страницу
    const handleVisibility = () => {
      if (!document.hidden && !isScreenOff) {
        requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearInterval(tickInterval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [requestWakeLock, isScreenOff]);

  // ---- Слайдшоу таймер ----
  useEffect(() => {
    if (isPaused || isScreenOff || photos.length === 0) {
      if (slideTimerRef.current) {
        clearInterval(slideTimerRef.current);
        slideTimerRef.current = null;
      }
      return;
    }

    slideTimerRef.current = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % photos.length);
    }, SLIDE_INTERVAL);

    return () => {
      if (slideTimerRef.current) {
        clearInterval(slideTimerRef.current);
      }
    };
  }, [isPaused, isScreenOff, photos.length]);

  // ---- Автоскрытие контролов ----
  useEffect(() => {
    if (showControls) {
      if (controlsTimerRef.current) {
        clearTimeout(controlsTimerRef.current);
      }
      controlsTimerRef.current = setTimeout(() => {
        setShowControls(false);
      }, 4000);
    }

    return () => {
      if (controlsTimerRef.current) {
        clearTimeout(controlsTimerRef.current);
      }
    };
  }, [showControls]);

  // ---- Обработчики ----
  const handleTap = () => {
    if (isScreenOff) {
      setIsScreenOff(false);
      requestWakeLock();
    } else {
      setShowControls(true);
    }
  };

  const handleScreenOff = () => {
    setIsScreenOff(true);
    setShowControls(false);
    // Освобождаем wake lock при выключении экрана
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % photos.length);
  };

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + photos.length) % photos.length);
  };

  const handlePause = () => {
    setIsPaused((prev) => !prev);
  };

  // ---- Рендер ----
  if (isLoading) {
    return (
      <div className="fixed inset-0 bg-black flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-white/20 border-t-white rounded-full animate-spin mx-auto mb-3" />
          <p className="text-white/70 text-sm">Загрузка фото...</p>
        </div>
      </div>
    );
  }

  // Предыдущий и текущий слайд для плавного перехода
  const prevIndex = (currentIndex - 1 + photos.length) % photos.length;

  return (
    <div className="fixed inset-0 bg-black overflow-hidden select-none">
      {/* Слайды */}
      <div className="absolute inset-0">
        {/* Предыдущий слайд (уходит) */}
        <div
          className="absolute inset-0 bg-cover bg-center transition-opacity duration-[1500ms] ease-in-out"
          style={{
            backgroundImage: `url(${photos[prevIndex]})`,
            opacity: 1,
          }}
        />
        {/* Текущий слайд (появляется) */}
        <div
          className="absolute inset-0 bg-cover bg-center transition-opacity duration-[1500ms] ease-in-out"
          style={{
            backgroundImage: `url(${photos[currentIndex]})`,
            opacity: 1,
          }}
        />
      </div>

      {/* Зона тапа */}
      <div className="absolute inset-0 z-40" onClick={handleTap} />

      {/* Статус */}
      <div
        className={`fixed top-3 left-3 z-50 text-[10px] transition-opacity duration-300 ${
          showControls ? "opacity-100" : "opacity-0"
        } ${statusError ? "text-red-400" : "text-white/50"}`}
      >
        {statusText}
        {isPaused && " • Пауза"}
      </div>

      {/* Контролы */}
      <div
        className={`fixed bottom-5 right-5 z-50 flex gap-2.5 transition-opacity duration-300 ${
          showControls ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <button
          className="w-11 h-11 rounded-full bg-black/50 backdrop-blur-md text-white text-lg flex items-center justify-center active:scale-90 transition-transform"
          onClick={(e) => {
            e.stopPropagation();
            handlePrev();
          }}
          aria-label="Предыдущее фото"
        >
          ◀
        </button>
        <button
          className="w-11 h-11 rounded-full bg-black/50 backdrop-blur-md text-white text-lg flex items-center justify-center active:scale-90 transition-transform"
          onClick={(e) => {
            e.stopPropagation();
            handlePause();
          }}
          aria-label={isPaused ? "Продолжить" : "Пауза"}
        >
          {isPaused ? "▶" : "⏸"}
        </button>
        <button
          className="w-11 h-11 rounded-full bg-black/50 backdrop-blur-md text-white text-lg flex items-center justify-center active:scale-90 transition-transform"
          onClick={(e) => {
            e.stopPropagation();
            handleNext();
          }}
          aria-label="Следующее фото"
        >
          ▶
        </button>
        <button
          className="w-11 h-11 rounded-full bg-black/50 backdrop-blur-md text-white text-lg flex items-center justify-center active:scale-90 transition-transform"
          onClick={(e) => {
            e.stopPropagation();
            handleScreenOff();
          }}
          aria-label="Выключить экран"
        >
          ⏻
        </button>
      </div>

      {/* Экран выключен */}
      {isScreenOff && (
        <div
          className="fixed inset-0 bg-black z-[1000] flex items-center justify-center"
          onClick={handleTap}
        >
          <p className="text-white/10 text-xs text-center">
            Нажмите для включения
          </p>
        </div>
      )}

      {/* Скрытое видео для предотвращения автоблокировки iOS */}
      <video
        ref={videoRef}
        className="fixed -top-24 -left-24 w-px h-px opacity-0 pointer-events-none"
        playsInline
        loop
        muted
      >
        <source
          src="data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAAIZnJlZQAA"
          type="video/mp4"
        />
      </video>
    </div>
  );
}
