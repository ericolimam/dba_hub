import { imageUrl } from "@/lib/api-client";
import { initials } from "@/lib/session-user";
import { cn } from "@/lib/utils";

/** Logótipo de um registo (fornecedor, SO, SGBD) guardado na base de dados, ou as iniciais do nome. */
export function EntityLogo({
  name,
  logoId,
  className,
}: {
  name: string;
  logoId: string | null;
  className?: string;
}) {
  const src = imageUrl(logoId);
  return (
    <span
      className={cn(
        "flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-white text-[10px] font-semibold text-slate-600",
        className,
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-full object-contain p-0.5" loading="lazy" />
      ) : (
        initials(name)
      )}
    </span>
  );
}
