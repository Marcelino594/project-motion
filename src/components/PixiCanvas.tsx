import { useEffect, useRef } from 'react';
import * as PIXI from 'pixi.js';

interface PixiCanvasProps {
  onInit: (app: PIXI.Application) => void;
}

export function PixiCanvas({ onInit }: PixiCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<PIXI.Application | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    
    let isUnmounted = false;

    // To prevent strict mode from creating multiple canvases
    if (appRef.current) return;

    const initPixi = async () => {
      const app = new PIXI.Application();
      
      // Initialize the application with fixed 1080p resolution
      await app.init({
        width: 1920,
        height: 1080,
        backgroundColor: 0x111118,
        backgroundAlpha: 1, 
        resolution: 1,
        autoDensity: true,
        antialias: true,
      });

      // After async init, check if unmounted during await
      if (isUnmounted || !containerRef.current) {
        app.destroy(undefined, true);
        return;
      }

      // Force canvas to scale visually via CSS while maintaining 1080p internally
      app.canvas.style.width = '100%';
      app.canvas.style.height = '100%';
      app.canvas.style.objectFit = 'contain';

      containerRef.current.appendChild(app.canvas);
      appRef.current = app;
      
      onInit(app);
    };

    initPixi();

    return () => {
      isUnmounted = true;
      // Cleanup
      if (appRef.current) {
        appRef.current.destroy(undefined, true);
        appRef.current = null;
      }
    };
  }, [onInit]);

  return (
    <div 
      ref={containerRef} 
      className="w-full h-full border border-zinc-800 bg-zinc-900 rounded-xl overflow-hidden shadow-inner flex items-center justify-center relative"
    />
  );
}
