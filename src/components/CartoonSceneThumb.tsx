import { useEffect, useRef } from 'react';
import { drawCartoonScene } from '../utils/cartoonRenderer';

interface CartoonSceneThumbProps {
  sceneIndex: number;
  customSrc?: string;
  label: string;
}

export function CartoonSceneThumb({
  sceneIndex,
  customSrc,
  label,
}: CartoonSceneThumbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (customSrc) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = 320;
    canvas.height = 180;
    drawCartoonScene(ctx, 320, 180, sceneIndex, 1.2 + sceneIndex * 0.4, 'happy', false);
  }, [sceneIndex, customSrc]);

  if (customSrc) {
    return (
      <img
        src={customSrc}
        alt={label}
        referrerPolicy="no-referrer"
        className="aspect-video w-full object-cover transition-transform duration-200 group-hover:scale-105"
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-label={label}
      className="aspect-video w-full object-cover transition-transform duration-200 group-hover:scale-105"
    />
  );
}
