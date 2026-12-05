import { useLingui } from "@lingui/react/macro";
import { Spinner } from "puxel";
import { useEffect, useRef, useState } from "react";
import type { SkinModel } from "../types";
import "./skin-body.css";

interface SkinBodyProps {
  src?: string;
  variant?: SkinModel | null;
  scale?: number;
}

type ImageStatus = "idle" | "loading" | "loaded" | "error";

export function SkinBody({ src, variant, scale = 2 }: SkinBodyProps) {
  const { t } = useLingui();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<ImageStatus>(src ? "loading" : "idle");
  const armWidth = variant === "slim" ? 3 : 4;
  const width = 8 + armWidth * 2;
  const height = 32;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    context.clearRect(0, 0, width * scale, height * scale);
    if (!src) {
      setStatus("idle");
      return;
    }

    setStatus("loading");
    let cancelled = false;
    const image = new Image();

    image.onload = () => {
      if (cancelled) return;
      setStatus("loaded");

      const unit = image.width / 64;
      const bodyX = armWidth;

      const part = (
        sx: number,
        sy: number,
        sw: number,
        sh: number,
        dx: number,
        dy: number,
        dw: number,
        dh: number,
      ) => {
        context.drawImage(
          image,
          sx * unit,
          sy * unit,
          sw * unit,
          sh * unit,
          dx * scale,
          dy * scale,
          dw * scale,
          dh * scale,
        );
      };

      const mirrorPart = (
        sx: number,
        sy: number,
        sw: number,
        sh: number,
        dx: number,
        dy: number,
        dw: number,
        dh: number,
      ) => {
        context.save();
        context.translate((dx + dw) * scale, dy * scale);
        context.scale(-1, 1);
        context.drawImage(
          image,
          sx * unit,
          sy * unit,
          sw * unit,
          sh * unit,
          0,
          0,
          dw * scale,
          dh * scale,
        );
        context.restore();
      };

      context.imageSmoothingEnabled = false;
      context.clearRect(0, 0, width * scale, height * scale);

      if (image.height >= 64) {
        part(44, 20, armWidth, 12, 0, 8, armWidth, 12);
        part(36, 52, armWidth, 12, bodyX + 8, 8, armWidth, 12);
        part(4, 20, 4, 12, bodyX, 20, 4, 12);
        part(20, 52, 4, 12, bodyX + 4, 20, 4, 12);
      } else {
        part(44, 20, armWidth, 12, 0, 8, armWidth, 12);
        mirrorPart(44, 20, armWidth, 12, bodyX + 8, 8, armWidth, 12);
        part(4, 20, 4, 12, bodyX, 20, 4, 12);
        mirrorPart(4, 20, 4, 12, bodyX + 4, 20, 4, 12);
      }

      part(20, 20, 8, 12, bodyX, 8, 8, 12);
      part(8, 8, 8, 8, bodyX, 0, 8, 8);

      if (image.height >= 64) {
        part(40, 8, 8, 8, bodyX, 0, 8, 8);
      }
    };
    image.onerror = () => {
      if (!cancelled) setStatus("error");
    };
    image.src = src;

    return () => {
      cancelled = true;
    };
  }, [src, variant, scale, armWidth, width, height]);

  return (
    <span
      className={`skin-body-frame${status === "loading" ? " skin-body-frame--loading" : ""}`}
      aria-busy={status === "loading"}
      style={{ width: width * scale, height: height * scale }}
    >
      <canvas
        ref={canvasRef}
        width={width * scale}
        height={height * scale}
        className="skin-body"
      />
      {status === "loading" ? (
        <Spinner
          className="skin-body-spinner"
          size="sm"
          label={t`Loading skin...`}
        />
      ) : null}
      {status === "error" ? (
        <span className="skin-body-error">{t`Preview unavailable`}</span>
      ) : null}
    </span>
  );
}
