export type SetCookieCall = {
  name: string;
  value: string;
  options: Record<string, unknown> | undefined;
};

export const cookieJar = {
  value: undefined as string | undefined,
  sets: [] as SetCookieCall[],
  reset() {
    this.value = undefined;
    this.sets = [];
  },
  set(name: string, value: string, options?: Record<string, unknown>) {
    this.sets.push({ name, value, options });
    if (name !== "gym_session") return;
    this.value = value || undefined;
  },
};
