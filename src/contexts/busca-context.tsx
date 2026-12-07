import { useRouterState } from "@tanstack/react-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

/** Item (tarefa/subtarefa) aberto a partir da busca, para o botão "Voltar à pesquisa". */
export type BuscaRetorno = { tarefaId: string; subtarefaId?: string | null };

type BuscaContextValue = {
  open: boolean;
  /** Fechar "normalmente" (sem retorno pendente) zera termo, scroll e último item. */
  setOpen: (open: boolean) => void;
  termo: string;
  setTermo: (termo: string) => void;
  retorno: BuscaRetorno | null;
  /** Chamar ANTES de navegar para o item. */
  setRetorno: (retorno: BuscaRetorno | null, itemKey?: string | null) => void;
  descartarRetorno: () => void;
  /** Reabre a busca com termo/scroll/último item guardados e consome o retorno. */
  voltarParaBusca: () => void;
  saveScrollTop: (value: number) => void;
  /** Lê (e consome) o estado a restaurar ao reabrir via voltarParaBusca. */
  consumeRestore: () => { scrollTop: number; itemKey: string | null } | null;
};

const BuscaContext = createContext<BuscaContextValue | null>(null);

/** Estado da busca em memória (sem ?q= na URL). Provider no AppShell. */
export function BuscaProvider({ children }: { children: ReactNode }) {
  const [open, setOpenState] = useState(false);
  const [termo, setTermo] = useState("");
  const [retorno, setRetornoState] = useState<BuscaRetorno | null>(null);

  const openRef = useRef(false);
  const retornoRef = useRef<BuscaRetorno | null>(null);
  const scrollTopRef = useRef(0);
  const itemKeyRef = useRef<string | null>(null);
  const restoreRef = useRef(false);

  const resetBusca = useCallback(() => {
    setTermo("");
    scrollTopRef.current = 0;
    itemKeyRef.current = null;
    restoreRef.current = false;
  }, []);

  const setOpen = useCallback(
    (next: boolean) => {
      openRef.current = next;
      setOpenState(next);
      if (!next && !retornoRef.current) resetBusca();
    },
    [resetBusca],
  );

  const setRetorno = useCallback((next: BuscaRetorno | null, itemKey?: string | null) => {
    retornoRef.current = next;
    setRetornoState(next);
    if (itemKey !== undefined) itemKeyRef.current = itemKey;
  }, []);

  const descartarRetorno = useCallback(() => {
    if (!retornoRef.current) return;
    retornoRef.current = null;
    setRetornoState(null);
    // Sem retorno e com a busca fechada: não deixar termo antigo para a próxima abertura.
    if (!openRef.current) resetBusca();
  }, [resetBusca]);

  const voltarParaBusca = useCallback(() => {
    retornoRef.current = null;
    setRetornoState(null);
    restoreRef.current = true;
    openRef.current = true;
    setOpenState(true);
  }, []);

  const saveScrollTop = useCallback((value: number) => {
    scrollTopRef.current = value;
  }, []);

  const consumeRestore = useCallback(() => {
    if (!restoreRef.current) return null;
    restoreRef.current = false;
    return { scrollTop: scrollTopRef.current, itemKey: itemKeyRef.current };
  }, []);

  // Trocar de rota (fora de /tarefas) descarta o retorno.
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    if (pathname !== "/tarefas") descartarRetorno();
  }, [pathname, descartarRetorno]);

  const value = useMemo(
    () => ({
      open,
      setOpen,
      termo,
      setTermo,
      retorno,
      setRetorno,
      descartarRetorno,
      voltarParaBusca,
      saveScrollTop,
      consumeRestore,
    }),
    [
      open,
      setOpen,
      termo,
      retorno,
      setRetorno,
      descartarRetorno,
      voltarParaBusca,
      saveScrollTop,
      consumeRestore,
    ],
  );

  return <BuscaContext.Provider value={value}>{children}</BuscaContext.Provider>;
}

export function useBusca(): BuscaContextValue {
  const ctx = useContext(BuscaContext);
  if (!ctx) throw new Error("useBusca deve ser usado dentro de BuscaProvider (AppShell)");
  return ctx;
}
