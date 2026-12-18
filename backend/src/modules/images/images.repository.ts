import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";

export interface StoredImage {
  id: string;
  data: Buffer;
  mimeType: string;
  size: number;
  createdAt: Date;
}

export interface ImageRepository {
  create(data: { data: Buffer; mimeType: string; createdById: string }): Promise<{ id: string }>;
  findById(id: string): Promise<StoredImage | null>;
  exists(id: string): Promise<boolean>;
  /** Elimina a imagem se existir (ignora se já não existir). */
  delete(id: string): Promise<void>;
}

export class PrismaImageRepository implements ImageRepository {
  constructor(private readonly prisma: PrismaClient) {}

  create({ data, mimeType, createdById }: { data: Buffer; mimeType: string; createdById: string }) {
    return this.prisma.image.create({
      data: { data: new Uint8Array(data), mimeType, size: data.length, createdById },
      select: { id: true },
    });
  }

  async findById(id: string) {
    const image = await this.prisma.image.findUnique({
      where: { id },
      select: { id: true, data: true, mimeType: true, size: true, createdAt: true },
    });
    return image ? { ...image, data: Buffer.from(image.data) } : null;
  }

  async exists(id: string) {
    return (await this.prisma.image.count({ where: { id } })) > 0;
  }

  async delete(id: string) {
    await this.prisma.image.deleteMany({ where: { id } });
  }
}

export class InMemoryImageRepository implements ImageRepository {
  public items = new Map<string, StoredImage>();

  async create({ data, mimeType }: { data: Buffer; mimeType: string; createdById: string }) {
    const id = randomUUID();
    this.items.set(id, { id, data, mimeType, size: data.length, createdAt: new Date() });
    return { id };
  }

  async findById(id: string) {
    return this.items.get(id) ?? null;
  }

  async exists(id: string) {
    return this.items.has(id);
  }

  async delete(id: string) {
    this.items.delete(id);
  }
}
