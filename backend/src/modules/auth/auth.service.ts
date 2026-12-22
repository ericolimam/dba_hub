import { Errors } from "../../lib/errors.js";
import { DUMMY_PASSWORD_HASH, verifyPassword } from "../../lib/password.js";
import { ALL_PERMISSIONS, toPermissionKeys, type Permission } from "../../shared/modules.js";
import type { AuthRepository, AuthUserRecord } from "./auth.repository.js";

/** Utilizador autenticado num pedido. Construído a partir da base de dados em cada pedido. */
export interface Actor {
  userId: string;
  name: string;
  profileId: string;
  /** Tem o perfil de sistema (Administrador). */
  isAdmin: boolean;
  permissions: ReadonlySet<Permission>;
}

/** Dados devolvidos ao frontend no login e em /auth/me. */
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  photoId: string | null;
  profileName: string;
  permissions: Permission[];
}

export class AuthService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async login(email: string, password: string): Promise<SessionUser> {
    const user = await this.repository.findByEmail(email);
    // Verifica sempre um hash, mesmo sem utilizador, para não revelar e-mails existentes pelo tempo de resposta.
    const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user || !valid) throw Errors.unauthorized("INVALID_CREDENTIALS");
    if (!user.active) throw Errors.forbidden("USER_INACTIVE");
    await this.repository.recordLogin(user.id, this.now());
    return this.toSessionUser(user);
  }

  /** Devolve o Actor do utilizador, ou null se já não puder aceder (inexistente ou inativo). */
  async resolveActor(userId: string): Promise<Actor | null> {
    const user = await this.repository.findById(userId);
    if (!user?.active) return null;
    return {
      userId: user.id,
      name: user.name,
      profileId: user.profile.id,
      isAdmin: user.profile.isSystem,
      permissions: new Set(this.permissionsOf(user)),
    };
  }

  async getSessionUser(userId: string): Promise<SessionUser> {
    const user = await this.repository.findById(userId);
    if (!user?.active) throw Errors.unauthorized("SESSION_INVALID");
    return this.toSessionUser(user);
  }

  private permissionsOf(user: AuthUserRecord): Permission[] {
    // O perfil de sistema (Administrador) tem sempre acesso total: evita ficar sem ninguém a administrar.
    if (user.profile.isSystem) return [...ALL_PERMISSIONS];
    if (!user.profile.active) return [];
    return toPermissionKeys(user.profile.permissions);
  }

  private toSessionUser(user: AuthUserRecord): SessionUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      photoId: user.photoId,
      profileName: user.profile.name,
      permissions: this.permissionsOf(user),
    };
  }
}
