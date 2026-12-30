import { invoke, isTauri } from "@tauri-apps/api/core";

type Args = Record<string, unknown>;
type Demo = Record<string, (args: Args) => unknown>;

// Calls the desktop side. In a plain browser, window.demo can stand in for it.
export async function call<T>(name: string, args: Args = {}): Promise<T> {
  if (isTauri()) return invoke<T>(name, args);
  const demo = (window as { demo?: Demo }).demo?.[name];
  if (!demo) throw "This only works in the installed app.";
  return demo(args) as T;
}
