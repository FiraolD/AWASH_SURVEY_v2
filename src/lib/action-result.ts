export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function unwrap<T>(res: ActionResult<T>): T {
  if (!res.ok) {
    throw new Error(res.error);
  }
  return res.data;
}
