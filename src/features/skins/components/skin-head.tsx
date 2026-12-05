import { useEffect, useRef } from "react";
import "./skin-head.css";

interface SkinHeadProps {
  src?: string;
  size?: number;
}

export function SkinHead({ src, size = 64 }: SkinHeadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    context.clearRect(0, 0, size, size);
    if (!src) return;

    let cancelled = false;
    const image = new Image();

    image.onload = () => {
      if (cancelled) return;

      const unit = image.width / 64;
      context.imageSmoothingEnabled = false;
      context.clearRect(0, 0, size, size);
      context.drawImage(
        image,
        8 * unit,
        8 * unit,
        8 * unit,
        8 * unit,
        0,
        0,
        size,
        size,
      );

      if (image.height >= 64) {
        context.drawImage(
          image,
          40 * unit,
          8 * unit,
          8 * unit,
          8 * unit,
          0,
          0,
          size,
          size,
        );
      }
    };
    image.src = src;

    return () => {
      cancelled = true;
    };
  }, [src, size]);

  return <canvas ref={canvasRef} width={size} height={size} className="skin-head" />;
}
