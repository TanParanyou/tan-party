"use client";

import { Camera } from "lucide-react";
import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/Button";
import { useI18n } from "@/lib/i18n";
import { compressPhoto } from "@/lib/photo";

/** Hands back a compressed photo ready to upload, or null after a file that cannot be read. */
export function PhotoPicker({
  photo,
  onPick,
  type
}: {
  photo: Blob | null;
  type?: "image/png";
  onPick: (photo: Blob | null) => void;
}) {
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!photo) return setPreview(null);
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  return (
    <div className="flex flex-col items-start gap-3">
      {preview ? (
        <img
          src={preview}
          alt={t.contest.photo}
          className="aspect-[3/4] w-40 rounded-card border border-line object-cover"
        />
      ) : null}
      <label
        className={buttonClass(
          "outline",
          "relative min-h-11 cursor-pointer focus-within:outline-2 focus-within:outline-offset-2"
        )}
      >
        <Camera size={18} aria-hidden />
        {photo ? t.contest.changePhoto : t.contest.choosePhoto}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="absolute inset-0 cursor-pointer opacity-0"
          onChange={async (change) => {
            const file = change.target.files?.[0];
            change.target.value = "";
            if (!file) return;
            const compressed = await compressPhoto(file, type).catch(() => null);
            setFailed(!compressed);
            onPick(compressed);
          }}
        />
      </label>
      {failed ? (
        <p role="alert" className="text-sm font-bold">
          {t.contest.badPhoto}
        </p>
      ) : null}
    </div>
  );
}
