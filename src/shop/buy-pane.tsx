import {
  type ChangeEvent,
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { notify } from "@/feedback/status";
import { commands } from "@/platform/invoke";
import { Button } from "@/ui/primitives/button";
import { cn } from "@/ui/primitives/cn";
import { Input } from "@/ui/primitives/input";
import { PaneHead } from "@/workspace/pane";

import {
  euros,
  MAX_PER_ORDER,
  type Product,
  type Storefront,
} from "./storefront";

const KEY_FIELD_ID = "shop-api-key";
const QUANTITY_FIELD_ID = "shop-quantity";
const KEYS_PAGE = "https://www.nfa.pub/dashboard";

interface BuyPaneProps {
  onClose: () => void;
}

type View =
  | { kind: "loading" }
  | { kind: "key" }
  | { kind: "store"; store: Storefront };

export function BuyPane({ onClose }: BuyPaneProps) {
  const [view, setView] = useState<View>({ kind: "loading" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setView({ kind: "loading" });
    try {
      const store = await commands.shopStorefront();
      setView(store.has_key ? { kind: "store", store } : { kind: "key" });
    } catch (cause) {
      notify(String(cause), "error");
      setView({ kind: "key" });
    }
  }, []);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  const forgetKey = useCallback(async () => {
    await commands.forgetShopKey().catch(() => undefined);
    setView({ kind: "key" });
  }, []);

  return (
    <>
      <PaneHead
        actions={
          <>
            {view.kind === "store" ? (
              <Button
                disabled={busy}
                onClick={forgetKey}
                size="sm"
                variant="ghost"
              >
                Change key
              </Button>
            ) : null}
            <Button disabled={busy} onClick={onClose} size="sm" variant="ghost">
              Done
            </Button>
          </>
        }
        subtitle={
          view.kind === "store" ? (
            <span className="tabular-nums">
              Balance {euros(view.store.balance_cents)}
            </span>
          ) : null
        }
        title="Buy accounts"
      />
      <div className="flex min-h-0 max-w-xl flex-1 flex-col gap-4 overflow-y-auto px-6 pb-8">
        {view.kind === "loading" ? <StoreSkeleton /> : null}
        {view.kind === "key" ? <KeyForm onSaved={load} /> : null}
        {view.kind === "store" ? (
          <StoreForm
            busy={busy}
            onBusy={setBusy}
            onDone={load}
            store={view.store}
          />
        ) : null}
      </div>
    </>
  );
}

function StoreSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-1">
      {[0, 1, 2, 3, 4].map((row) => (
        <div className="h-9 rounded-md bg-muted/50" key={row} />
      ))}
    </div>
  );
}

function KeyForm({ onSaved }: { onSaved: () => Promise<void> }) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setKey(event.target.value);
    setError("");
  }, []);

  const submit = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      setSaving(true);
      try {
        await commands.saveShopKey(key);
        await onSaved();
      } catch (cause) {
        setError(String(cause));
      } finally {
        setSaving(false);
      }
    },
    [key, onSaved]
  );

  const openKeysPage = useCallback(() => {
    commands.openExternalUrl(KEYS_PAGE).catch(() => undefined);
  }, []);

  return (
    <form className="flex flex-col gap-2" onSubmit={submit}>
      <div className="flex items-baseline justify-between">
        <label className="font-medium text-sm" htmlFor={KEY_FIELD_ID}>
          nfa.pub API key
        </label>
        <Button
          className="h-auto px-0"
          onClick={openKeysPage}
          size="xs"
          type="button"
          variant="link"
        >
          Get a key
        </Button>
      </div>
      <div className="flex gap-2">
        <Input
          aria-describedby={error ? `${KEY_FIELD_ID}-error` : undefined}
          aria-invalid={error ? true : undefined}
          autoComplete="off"
          autoFocus
          className="font-mono"
          id={KEY_FIELD_ID}
          onChange={handleChange}
          placeholder="rsk_…"
          spellCheck={false}
          type="password"
          value={key}
        />
        <Button disabled={!key.trim() || saving} size="default" type="submit">
          Save key
        </Button>
      </div>
      <p
        className="min-h-4 text-destructive text-xs"
        id={`${KEY_FIELD_ID}-error`}
      >
        {error}
      </p>
    </form>
  );
}

function StoreForm({
  store,
  busy,
  onBusy,
  onDone,
}: {
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onDone: () => void;
  store: Storefront;
}) {
  const [kind, setKind] = useState(store.products[0]?.kind ?? "");
  const [quantity, setQuantity] = useState(1);
  // One key per order: retrying the same order after a failure never charges twice.
  const orderKey = useRef<string | null>(null);

  const product = store.products.find((item) => item.kind === kind);
  const limit = Math.min(MAX_PER_ORDER, product?.available ?? MAX_PER_ORDER);
  const total = (product?.price_cents ?? 0) * quantity;
  const affordable = total <= store.balance_cents;

  const pick = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setKind(event.target.value);
    orderKey.current = null;
  }, []);

  const handleQuantity = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const next = Math.floor(Number(event.target.value));
      if (Number.isFinite(next)) {
        setQuantity(Math.max(1, Math.min(limit, next)));
        orderKey.current = null;
      }
    },
    [limit]
  );

  const buy = useCallback(async () => {
    if (!product) {
      return;
    }
    orderKey.current ??= crypto.randomUUID();
    onBusy(true);
    notify("Buying accounts…");
    try {
      const message = await commands.buyAccounts(
        product.kind,
        quantity,
        orderKey.current
      );
      orderKey.current = null;
      notify(message);
      onBusy(false);
      onDone();
    } catch (cause) {
      notify(String(cause), "error");
      onBusy(false);
    }
  }, [onBusy, onDone, product, quantity]);

  if (store.products.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No CS2 accounts are in stock right now.
      </p>
    );
  }

  return (
    <>
      <fieldset aria-label="Account type" className="-mx-2 flex flex-col">
        {store.products.map((item) => (
          <ProductRow
            chosen={item.kind === kind}
            key={item.kind}
            onPick={pick}
            product={item}
          />
        ))}
      </fieldset>
      <div className="flex items-center justify-end gap-2 border-border border-t pt-4">
        <label
          className="text-muted-foreground text-sm"
          htmlFor={QUANTITY_FIELD_ID}
        >
          Quantity
        </label>
        <Input
          className="h-8 w-16 text-right tabular-nums"
          id={QUANTITY_FIELD_ID}
          max={limit}
          min={1}
          onChange={handleQuantity}
          type="number"
          value={quantity}
        />
        <Button
          className="ml-2 min-w-32"
          disabled={busy || !product || !affordable}
          onClick={buy}
          title={affordable ? undefined : "Not enough balance"}
        >
          Buy for {euros(total)}
        </Button>
      </div>
    </>
  );
}

function ProductRow({
  product,
  chosen,
  onPick,
}: {
  chosen: boolean;
  onPick: (event: ChangeEvent<HTMLInputElement>) => void;
  product: Product;
}) {
  return (
    <label
      className={cn(
        "flex h-9 shrink-0 cursor-pointer items-center gap-2.5 rounded-md px-2 text-sm transition-colors hover:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring/50",
        chosen ? "bg-accent text-foreground" : "text-muted-foreground"
      )}
      title={
        product.available === null ? undefined : `${product.available} in stock`
      }
    >
      <input
        checked={chosen}
        className="size-3 shrink-0 accent-foreground"
        name="shop-product"
        onChange={onPick}
        type="radio"
        value={product.kind}
      />
      <span className="min-w-0 flex-1 truncate">{product.name}</span>
      <span className="tabular-nums">{euros(product.price_cents)}</span>
    </label>
  );
}
