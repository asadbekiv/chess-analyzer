import { useCallback, useEffect, useRef, useState } from "react";
import { Engine, type Evaluation } from "./engine";

/** An engine that starts when first needed and stops with the component. */
export function useEngine() {
  const engine = useRef<Promise<Engine> | null>(null);

  useEffect(
    () => () => {
      engine.current?.then((e) => e.dispose()).catch(() => {});
      engine.current = null;
    },
    [],
  );

  return useCallback(async <T>(run: (engine: Engine) => Promise<T>): Promise<T> => {
    engine.current ??= (async () => {
      const e = new Engine();
      await e.init();
      return e;
    })();
    try {
      return await run(await engine.current);
    } catch (err) {
      engine.current = null;
      throw err;
    }
  }, []);
}

/** Evaluates the positions asked for, first ones first, and remembers the results. */
export function useEvaluations(wanted: string[], depth: number) {
  const withEngine = useEngine();
  const [found, setFound] = useState<Record<string, Evaluation | undefined>>({});
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const next = failed ? undefined : wanted.find((fen) => !found[fen]);

  // Runs again after each result, with whatever is wanted by then.
  useEffect(() => {
    if (!next || busy.current) return;
    busy.current = true;
    withEngine((engine) => engine.evaluate(next, depth, 2)).then(
      (result) => {
        busy.current = false;
        setFound((prev) => ({ ...prev, [next]: result }));
      },
      () => {
        busy.current = false;
        setFailed(true);
      },
    );
  }, [next, found, depth, withEngine]);

  return { found, failed, retry: () => setFailed(false) };
}
