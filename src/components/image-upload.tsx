"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ImageIcon, Loader2Icon, Trash2Icon, UploadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useErrorMessage } from "@/hooks/use-error-message";
import { apiFetch, imageUrl } from "@/lib/api-client";
import { cn } from "@/lib/utils";

const MAX_BYTES = 2 * 1024 * 1024;
const ACCEPT = "image/png,image/jpeg,image/webp,image/gif";

interface Props {
  id: string;
  /** Id da imagem guardada na base de dados, ou null. */
  value: string | null;
  onChange: (value: string | null) => void;
  /** O que mostrar sem imagem (ex.: iniciais). */
  placeholder?: React.ReactNode;
  disabled?: boolean;
  /** "round" para fotografias (circular e a preencher); por omissão, logótipos (quadrado, imagem inteira). */
  shape?: "square" | "round";
  className?: string;
}

/**
 * Envia a imagem logo ao escolher (POST /images, guardada em bytea) e devolve o id ao formulário.
 * O backend valida o tipo pelos bytes do ficheiro; aqui só se evita o pedido em casos óbvios.
 * A imagem anterior é apagada pelo backend quando o registo é gravado com a nova.
 */
export function ImageUpload({ id, value, onChange, placeholder, disabled, shape = "square", className }: Props) {
  const t = useTranslations("common");
  const errorMessage = useErrorMessage();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    if (file.size > MAX_BYTES) return setError(errorMessage("FILE_TOO_LARGE"));
    if (!ACCEPT.split(",").includes(file.type)) return setError(errorMessage("FILE_TYPE_NOT_ALLOWED"));

    const body = new FormData();
    body.append("file", file);
    setUploading(true);
    try {
      const result = await apiFetch<{ id: string }>("/images", { method: "POST", body });
      onChange(result.id);
    } catch (uploadError) {
      setError(errorMessage(uploadError));
    } finally {
      setUploading(false);
    }
  }

  const src = imageUrl(value);

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-center gap-3">
        <div
          className={cn(
            "flex size-16 shrink-0 items-center justify-center overflow-hidden border bg-muted/40",
            shape === "round" ? "rounded-full" : "rounded-lg",
          )}
        >
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt=""
              className={cn("size-full bg-white", shape === "round" ? "object-cover" : "object-contain")}
            />
          ) : (
            (placeholder ?? <ImageIcon className="size-6 text-muted-foreground" />)
          )}
        </div>
        {!disabled && (
          <div className="flex flex-col gap-1.5">
            <div className="flex gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
              >
                {uploading ? <Loader2Icon className="animate-spin" /> : <UploadIcon />}
                {uploading ? t("uploading") : value ? t("replaceImage") : t("uploadImage")}
              </Button>
              {value && !uploading && (
                <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
                  <Trash2Icon />
                  {t("removeImage")}
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{t("imageHint")}</p>
          </div>
        )}
      </div>
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
