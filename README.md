# ENS Widgets

[![npm](https://img.shields.io/npm/v/ens-widgets)](https://www.npmjs.com/package/ens-widgets)

A small, configurable React component for registering [ENS](https://ens.domains) names, built for ENSv2.

## Installation

Install the widgets library and its peer dependencies.

```bash
npm install ens-widgets wagmi viem @tanstack/react-query
```

Then import the stylesheet once, anywhere in your app. It's plain static CSS, so it works with any bundler or framework without extra config.

```ts
import 'ens-widgets/styles.css'
```

## Name Registration Widget

![The registration widget in light and dark themes](.github/screenshot.png)

The widget assumes your app is already wrapped in [`<WagmiProvider>`](https://wagmi.sh/react/api/WagmiProvider) and a [`<QueryClientProvider>`](https://tanstack.com/query/latest/docs/framework/react/reference/QueryClientProvider), with Ethereum mainnet and/or Sepolia in your wagmi config. It works with wagmi v2 and v3.

```jsx
import { RegistrationWidget } from 'ens-widgets'
import { useConnectModal } from '@rainbow-me/rainbowkit'

export default function Page() {
  const { openConnectModal } = useConnectModal()

  return <RegistrationWidget connectAction={openConnectModal} />
}
```

Props (all optional):

- `connectAction`: a function that opens your app's wallet connect modal, like [RainbowKit's](https://www.rainbowkit.com/docs/modal-hooks) `openConnectModal` or [ConnectKit's](https://docs.family.co/connectkit/api-reference#usemodal-hook) `setOpen`
- `hasContainer`: if true (default), the widget is wrapped in a card with padding and a border
- `hasHeader`: if true (default), the widget has a title and a link to [ens.domains](https://ens.domains/)
- `name`: a preset name to register (locks the name input)
- `onStatusUpdate`: a callback with the status of the registration: `idle`, `active`, `error` or `success`
- `shadowless`: if true, the card has no shadow
- `theme`: `light` (default), `dark`, or `system` to follow the user's OS setting
- `referrer`: an address credited as the referrer on every registration. ENSv2's registrar indexes it in the `NameRegistered` event, for on-chain attribution
- `defaultPaymentToken`: `usdc` (default) or `dai`
- `className`: a class name for the widget root

### How registration works

Names on the ENSv2 `.eth` registrar are paid for in USDC or DAI. Each name points at the registrant's own resolver: an ENSv2 `PermissionedResolver` that only they control, deployed through ENS's `VerifiableFactory` at an address derived from their account (the same one [ENS CLI](https://github.com/ensdomains/ens-cli)'s `resolver deploy` uses). It's deployed the first time someone registers with the widget and reused after that, with the name's ETH address set on it so the name resolves right away.

1. **Check.** The whole registration is simulated with `eth_simulateV1`, and the account's token balance and ETH for gas are checked, before anything is sent.
2. **Commit**, which starts the 60 second wait that protects the name from front-running.
3. **Set up** what's needed: approve the payment token, deploy or configure the resolver, and set the primary name (on by default for accounts without one). Steps that aren't needed are skipped.
4. **Register** once the wait is over.

Wallets that already support atomic batches ([EIP-5792](https://eips.ethereum.org/EIPS/eip-5792) `atomic` capability `supported`) get steps 3 and 4 as one confirmation after the wait. Every other wallet sends the setup one transaction at a time during the wait, so only registering is left at the end. The widget never asks a wallet to upgrade its account (EIP-7702) to enable batching.

Each transaction sets its own gas limit and fee from the simulation (gas used + 30%, live gas price + 10%), since wallets tend to overestimate. The form shows the estimated network fee for the whole registration.

Progress is saved in `localStorage` once the commit is sent. If the page is reloaded, the registration reopens and continues on its own when the same account connects, and a Reset button clears it.

### RPC

The widget has no RPC of its own: it reads and sends through your app's wagmi config. Its own contract reads are batched with Multicall3. To batch everything else too, enable batching on your transports. The examples use [PublicNode](https://publicnode.com):

```ts
createConfig({
  // ...
  transports: {
    [mainnet.id]: http('https://ethereum-rpc.publicnode.com', { batch: true }),
    [sepolia.id]: http('https://ethereum-sepolia-rpc.publicnode.com', {
      batch: true,
    }),
  },
  batch: { multicall: true },
})
```

## Running examples

Clone this repo and install dependencies with [Bun](https://bun.sh).

```bash
git clone https://github.com/gskril/ens-widgets.git
cd ens-widgets
bun install
```

Build the widget once, then start the code bundler for the widget and the example Vite app.

```bash
bun run build:widget
bun run dev # or dev:next for the Next.js example (after dev:widget)
```

Any changes to [packages/widget](packages/widget) or [examples/vite](examples/vite) will auto-reload the page.

### End-to-end testing

[`examples/vite/e2e.html`](examples/vite/e2e.html) renders the widget with a built-in test wallet that sends transactions to an [Anvil](https://getfoundry.sh) fork. It can act as a wallet that batches (`wallet=7702`) or one that doesn't (`wallet=eoa`). See [`e2e.tsx`](examples/vite/src/e2e.tsx) for the URL parameters.

```bash
anvil --fork-url <mainnet rpc> --block-time 2 --hardfork prague
bun run dev:vite # then open /e2e.html?rpc=http://127.0.0.1:8545&account=<unlocked anvil account>&wallet=eoa
```

## Development

The widget is styled with [zyzz](https://zyzz.style), which compiles every style to static CSS at build time, so there's no runtime style injection and no CSS-in-JS dependency for consumers. Design tokens live in [`zyzz.config.ts`](packages/widget/src/zyzz.config.ts). Contract calls use [viem](https://viem.sh) directly, with ENSv2 addresses and ABIs in [`contracts.ts`](packages/widget/src/lib/contracts.ts).
