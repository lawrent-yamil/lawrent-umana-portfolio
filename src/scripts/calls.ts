/** Methods of something on the other side of a worker. Calling them returns nothing. */
export type Calls<T> = {
  [Name in keyof T as T[Name] extends (...args: never[]) => void ? Name : never]: T[Name];
};

/** Each call travels as a message with the name of the method and what it was called with. */
export type Call = [name: string, ...args: unknown[]];

export const callsTo = <T>(port: { postMessage(message: Call): void }) =>
  new Proxy({} as Calls<T>, {
    get:
      (_, name: string) =>
      (...args: unknown[]) =>
        port.postMessage([name, ...args]),
  });
