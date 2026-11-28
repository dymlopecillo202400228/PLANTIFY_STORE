# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## PWA upgrade
Use Node 22. Run `npm install` (updates the lockfile for the new PWA dependency), then `npm run build` and `npm run preview`. Copy `.env.example` to `.env` for local configuration. Keep the existing API URL until the backend supports `/api/v1`; the API client accepts either version. Set the Vercel environment variable and Render CORS origin to the deployed frontend. Do not put secrets in Vite variables.

Test installation and offline catalog in a production build over HTTPS or localhost. Visit the catalog online first. Offline cart viewing is limited to the current session's in-memory snapshot; authenticated responses are not service-worker cached. Test the four required viewport sizes and Lighthouse. Product/order detail routes require corresponding backend endpoints. Checkout sends an idempotency header; the backend must enforce it. Coupon integration requires the actual backend contract and is not included. No live build, payment, or Lighthouse verification was possible in the editing environment because npm registry access failed.
