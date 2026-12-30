import type { Connection, PostRecord } from "../store";

export class DirectError extends Error {
  constructor(message: string, public reconnect = false) {
    super(message);
  }
}

export type PublishContext = {
  connection: Connection;
  token: string; // decrypted
  post: PostRecord;
  caption: string;
};

export type PublishResult = { id: string; url?: string };

export type NewConnection = Omit<Connection, "id" | "connectedAt">;
