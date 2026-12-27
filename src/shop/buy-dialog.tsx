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
import { SetUpAfterToggle, useSetUpAfter } from "@/setup/set-up-after-toggle";
import { Button } from "@/ui/primitives/button";
import { cn } from "@/ui/primitives/cn";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/primitives/dialog";
import { Input } from "@/ui/primitives/input";

import {
  euros,
  MAX_PER_ORDER,
  type Product,
  type Storefront,
} from "./storefront";

const KEY_FIELD_ID = "shop-api-key";
const QUANTITY_FIELD_ID = "shop-quantity";
const KEYS_PAGE = "https://www.nfa.pub/dashboard";

interface BuyDialogProps {
  onClose: () => void;
  /** Open Set up for the accounts just bought. */
  onSetUp: (steamids: string[]) => void;
  open: boolean;
}

type View =
  | { kind: "loading" }
  | { kind: "key" }
  | { kind: "store"; store: Storefront };

export function BuyDialog({ open, onClose, onSetUp }: BuyDialogProps) {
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
    if (open) {
      load().catch(() => undefined);
    }
  }, [open, load]);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!(next || busy)) {
        onClose();
      }
    },
    [busy, onClose]
  );

  const finish = useCallback(
    (steamids: string[]) => {
      onClose();
      if (steamids.length > 0) {
        onSetUp(steamids);
      }
    },
    [onClose, onSetUp]
  );

  const forgetKey = useCallback(async () => {
    await commands.forgetShopKey().catch(() => undefined);
    setView({ kind: "key" });
  }, []);

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Buy accounts</DialogTitle>
        </DialogHeader>
        {view.kind === "loading" ? <StoreSkeleton /> : null}
        {view.kind === "key" ? (
          <KeyForm onCancel={onClose} onSaved={load} />
        ) : null}
        {view.kind === "store" ? (
          <StoreForm
            busy={busy}
            onBought={finish}
            onBusy={setBusy}
            onCancel={onClose}
            onChangeKey={forgetKey}
            onDone={onClose}
            store={view.store}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function StoreSkeleton() {
  return (
    <DialogBody aria-busy="true">
      <div className="h-4 w-24 rounded bg-muted" />
      <div className="flex flex-col gap-1">
        {[0, 1, 2, 3].map((row) => (
          <div className="h-8 rounded-md bg-muted/60" key={row} />
        ))}
      </div>
      <div className="h-8" />
    </DialogBody>
  );
}

function KeyForm({
  onCancel,
  onSaved,
}: {
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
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
    <form className="contents" onSubmit={submit}>
      <DialogBody>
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
        <p
          className="min-h-4 text-destructive text-xs"
          id={`${KEY_FIELD_ID}-error`}
        >
          {error}
        </p>
      </DialogBody>
      <DialogFooter>
        <Button onClick={onCancel} size="sm" type="button" variant="outline">
          Cancel
        </Button>
        <Button disabled={!key.trim() || saving} size="sm" type="submit">
          Save key
        </Button>
      </DialogFooter>
    </form>
  );
}

function StoreForm({
  store,
  busy,
  onBusy,
  onBought,
  onCancel,
  onChangeKey,
  onDone,
}: {
  busy: boolean;
  /** Called with the accounts bought when Set up should follow. */
  onBought: (steamids: string[]) => void;
  onBusy: (busy: boolean) => void;
  onCancel: () => void;
  onChangeKey: () => void;
  onDone: () => void;
  store: Storefront;
}) {
  const [kind, setKind] = useState(store.products[0]?.kind ?? "");
  const [quantity, setQuantity] = useState(1);
  const { setUpAfter, setSetUpAfter } = useSetUpAfter();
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
      const bought = await commands.buyAccounts(
        product.kind,
        quantity,
        orderKey.current
      );
      orderKey.current = null;
      notify(bought.message);
      onBusy(false);
      if (setUpAfter) {
        onBought(bought.steamids);
      } else {
        onDone();
      }
    } catch (cause) {
      notify(String(cause), "error");
      onBusy(false);
    }
  }, [onBought, onBusy, onDone, product, quantity, setUpAfter]);

  if (store.products.length === 0) {
    return (
      <>
        <DialogBody>
          <p className="text-muted-foreground text-sm">
            No CS2 accounts are in stock right now.
          </p>
        </DialogBody>
        <DialogFooter>
          <Button onClick={onCancel} size="sm" variant="outline">
            Close
          </Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <>
      <DialogBody>
        <div className="flex items-baseline justify-between text-xs">
          <span className="font-medium">Account type</span>
          <span className="text-muted-foreground tabular-nums">
            Balance {euros(store.balance_cents)}
          </span>
        </div>
        <fieldset
          aria-label="Account type"
          className="-mx-1 flex max-h-56 flex-col overflow-y-auto"
        >
          {store.products.map((item) => (
            <ProductRow
              chosen={item.kind === kind}
              key={item.kind}
              onPick={pick}
              product={item}
            />
          ))}
        </fieldset>
        <div className="flex items-center justify-between gap-3">
          <label className="font-medium text-xs" htmlFor={QUANTITY_FIELD_ID}>
            Quantity
          </label>
          <Input
            className="h-7 w-16 text-right tabular-nums"
            id={QUANTITY_FIELD_ID}
            max={limit}
            min={1}
            onChange={handleQuantity}
            type="number"
            value={quantity}
          />
        </div>
        <SetUpAfterToggle
          checked={setUpAfter}
          disabled={busy}
          id="shop-set-up-after"
          label="Set up after buying"
          onChange={setSetUpAfter}
        />
      </DialogBody>
      <DialogFooter>
        <Button
          className="mr-auto"
          disabled={busy}
          onClick={onChangeKey}
          size="sm"
          variant="ghost"
        >
          Change key
        </Button>
        <Button disabled={busy} onClick={onCancel} size="sm" variant="outline">
          Cancel
        </Button>
        <Button
          disabled={busy || !product || !affordable}
          onClick={buy}
          size="sm"
          title={affordable ? undefined : "Not enough balance"}
        >
          Buy for {euros(total)}
        </Button>
      </DialogFooter>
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
        "flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 text-sm transition-colors hover:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring/50",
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
