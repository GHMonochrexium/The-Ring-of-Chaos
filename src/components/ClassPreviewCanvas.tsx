import { useEffect, useRef } from 'react';
import { renderPreviewFighter2D } from '../game/fighterRenderer';
import { FighterClass } from '../game/types';

interface ClassPreviewCanvasProps {
  fighterClass: FighterClass;
  className?: string;
}

export function ClassPreviewCanvas({
  fighterClass,
  className = '',
}: ClassPreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(120, Math.floor(rect.width));
        const h = Math.max(120, Math.floor(rect.height));

        if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
          canvas.width = Math.floor(w * dpr);
          canvas.height = Math.floor(h * dpr);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderPreviewFighter2D(ctx, fighterClass, w, h, (now - start) / 1000);
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [fighterClass]);

  return <canvas ref={canvasRef} className={`block w-full h-full ${className}`} />;
}
