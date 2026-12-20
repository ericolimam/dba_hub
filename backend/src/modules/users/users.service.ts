import { Errors } from "../../lib/errors.js";
import { hashPassword, verifyPassword } from "../../lib/password.js";
import type { AuditService } from "../audit/audit.service.js";
import type { Actor } from "../auth/auth.service.js";
import type { ImageService } from "../images/images.service.js";
import type { ProfileRepository } from "../profiles/profiles.repository.js";
import type { AccountInput, User, UserInput, UserListParams, UserRepository } from "./users.repository.js";

const MODULE = "users";

export class UserService {
  constructor(
    private readonly repository: UserRepository,
    private readonly profiles: ProfileRepository,
    private readonly images: ImageService,
    private readonly audit: AuditService,
  ) {}

  list(params: UserListParams) {
    return this.repository.list(params);
  }

  async get(id: string) {
    const user = await this.repository.findById(id);
    if (!user) throw Errors.notFound("USER_NOT_FOUND");
    return user;
  }

  async create(actor: Actor, { password, ...input }: UserInput & { password: string }) {
    await this.assertEmailAvailable(input.email);
    await this.assertProfile(input.profileId);
    await this.images.assertExists(input.photoId);
    const user = await this.repository.create({ ...input, passwordHash: await hashPassword(password) }, actor.userId);
    await this.audit.created(actor, MODULE, user, user.name);
    return user;
  }

  async update(actor: Actor, id: string, input: Partial<UserInput>) {
    const before = await this.get(id);
    if (input.email !== undefined && input.email !== before.email) await this.assertEmailAvailable(input.email, id);
    if (input.profileId !== undefined && input.profileId !== before.profileId) await this.assertProfile(input.profileId);
    if (input.photoId !== undefined) await this.images.assertExists(input.photoId);

    const losesAccess = input.active === false && before.active;
    const changesProfile = input.profileId !== undefined && input.profileId !== before.profileId;
    // O próprio utilizador não se pode inativar nem mudar de perfil (perderia o acesso).
    if (id === actor.userId && (losesAccess || changesProfile)) throw Errors.badRequest("USER_SELF_LOCKOUT");
    if (losesAccess || changesProfile) await this.assertNotLastAdmin(before);

    const user = await this.repository.update(id, input);
    if (input.photoId !== undefined) await this.images.release(before.photoId, user.photoId);
    await this.audit.updated(actor, MODULE, before, user, user.name);
    return user;
  }

  /** Só elimina utilizadores sem atividade registada; caso contrário, inativar (o histórico mantém-se). */
  async remove(actor: Actor, id: string) {
    const user = await this.get(id);
    if (id === actor.userId) throw Errors.badRequest("USER_SELF_LOCKOUT");
    await this.assertNotLastAdmin(user);
    if ((await this.repository.countActivity(id)) > 0) throw Errors.conflict("USER_IN_USE");
    await this.repository.delete(id);
    await this.images.release(user.photoId, null);
    await this.audit.deleted(actor, MODULE, user, user.name);
  }

  /** Definição de password por um administrador (sem pedir a atual). */
  async resetPassword(actor: Actor, id: string, password: string) {
    const user = await this.get(id);
    await this.repository.setPasswordHash(id, await hashPassword(password));
    await this.audit.passwordChanged(actor, MODULE, user, user.name);
  }

  // ----- O próprio utilizador ("O meu perfil") -----

  async getAccount(actor: Actor) {
    const user = await this.repository.findById(actor.userId);
    if (!user) throw Errors.unauthorized("SESSION_INVALID");
    return user;
  }

  async updateAccount(actor: Actor, input: AccountInput) {
    const before = await this.getAccount(actor);
    if (input.photoId !== undefined) await this.images.assertExists(input.photoId);
    const user = await this.repository.update(actor.userId, input);
    if (input.photoId !== undefined) await this.images.release(before.photoId, user.photoId);
    await this.audit.updated(actor, MODULE, before, user, user.name);
    return user;
  }

  async changeOwnPassword(actor: Actor, currentPassword: string, newPassword: string) {
    const user = await this.getAccount(actor);
    const hash = await this.repository.getPasswordHash(actor.userId);
    if (!hash || !(await verifyPassword(currentPassword, hash))) throw Errors.badRequest("INVALID_CURRENT_PASSWORD");
    await this.repository.setPasswordHash(actor.userId, await hashPassword(newPassword));
    await this.audit.passwordChanged(actor, MODULE, user, user.name);
  }

  // ----- Validações -----

  private async assertEmailAvailable(email: string, exceptId?: string) {
    const existing = await this.repository.findIdByEmail(email);
    if (existing && existing !== exceptId) throw Errors.conflict("USER_EMAIL_TAKEN");
  }

  /** O perfil tem de existir e estar ativo quando é escolhido (um utilizador antigo continua editável). */
  private async assertProfile(profileId: string) {
    const profile = await this.profiles.findById(profileId);
    if (!profile) throw Errors.badRequest("PROFILE_NOT_FOUND");
    if (!profile.active) throw Errors.badRequest("PROFILE_INACTIVE");
  }

  /** Tem de ficar sempre pelo menos um Administrador ativo. */
  private async assertNotLastAdmin(user: User) {
    if (user.active && user.profile.isSystem && (await this.repository.countActiveAdmins()) <= 1) {
      throw Errors.badRequest("LAST_ADMIN");
    }
  }
}
