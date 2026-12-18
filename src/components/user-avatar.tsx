import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { imageUrl } from "@/lib/api-client";
import { initials } from "@/lib/session-user";
import { cn } from "@/lib/utils";

interface Props {
  user: { name: string; photoId: string | null };
  size?: "sm" | "default" | "lg";
  className?: string;
}

/** Fotografia do utilizador (guardada na base de dados) ou as iniciais. */
export function UserAvatar({ user, size = "default", className }: Props) {
  return (
    <Avatar size={size} className={cn(className)}>
      <AvatarImage src={imageUrl(user.photoId)} alt={user.name} />
      <AvatarFallback className="bg-brand font-semibold text-brand-foreground">{initials(user.name)}</AvatarFallback>
    </Avatar>
  );
}
