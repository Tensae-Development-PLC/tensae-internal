import "express-serve-static-core";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  title: string;
};

declare module "express-serve-static-core" {
  interface Request {
    rawBody?: Buffer;
    user?: AuthUser;
  }
}
