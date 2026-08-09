import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & {
      id: string;
      globalRole: "USER" | "ADMIN";
    };
  }

  interface User {
    globalRole: "USER" | "ADMIN";
  }
}

declare module "@auth/core/adapters" {
  interface AdapterUser {
    globalRole: "USER" | "ADMIN";
  }
}
