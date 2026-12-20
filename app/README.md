> [!WARNING]
> This payment app is not audited. Verify recipient addresses and amounts carefully, and review every transaction in Safe before confirming it.

# ≠ — Lightweight Safe Wallet

A lightweight Safe App for preparing native-currency payments. Scan a wallet QR code or enter an address, set an amount, review the details, and send the transaction to Safe for confirmation.

## 📋 Overview

The app supports native currency transfers on the Safe's current network. It does not custody keys, execute transactions itself, or support ERC-20 tokens. Every payment is submitted to Safe for the connected wallet's normal review and confirmation.

## 🏗️ Architecture

### Core Components

- **App.tsx**: Payment form, QR scanning, validation, and Safe transaction submission
- **Safe Apps SDK**: Reads the connected Safe and submits transactions for Safe confirmation
- **Browser QR scanner**: Uses the browser's `BarcodeDetector` API and device camera; manual address entry remains available as a fallback

### Key Features

- **QR or manual recipient entry**: Accepts plain wallet addresses and `ethereum:` address QR codes
- **Review before sending**: Shows the recipient and amount before submitting to Safe
- **No key custody**: Safe retains control of signing and transaction confirmation
- **Responsive UI**: Designed for mobile and desktop

## 🚀 Getting Started

### Prerequisites

- Node.js 20+ and npm
- A Safe wallet accessible through the Safe Web App
- Access to a supported network (Ethereum Sepolia, Gnosis Chain, Base Sepolia)

### Installation

1. **Clone the repository**:

   ```bash
   git clone https://github.com/safe-research/policy-engine.git
   cd policy-engine/app
   ```

2. **Install dependencies**:

   ```bash
   npm install
   ```

3. **Start development server**:

   ```bash
   npm run dev
   ```

4. **Build for production**:
   ```bash
   npm run build
   ```

### Using the app

1. **Open in Safe Web App**:
   - Open your Safe at [Safe Wallet](https://app.safe.global/)
   - Navigate to the Apps section and add the app URL (for local development, `http://localhost:3000`)
   - Connect a Safe, scan a recipient QR or enter an address, and choose an amount
   - Review the payment and complete confirmation in Safe

2. **QR scanning** requires camera permission and a secure context (`https` or `localhost`). Browsers without `BarcodeDetector` can still use manual address entry.

## 🔧 Development

### Scripts

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build production bundle
- `npm run lint` - Run ESLint for code quality

### Code Quality

- **TypeScript**: Strict type checking enabled
- **ESLint**: Code linting with React and TypeScript rules
- **Prettier**: Code formatting (configured in `.prettierrc`)
- **Material-UI**: Consistent component styling and theming

### Development Guidelines

1. **Type Safety**: All components and functions must be properly typed
2. **Error Handling**: Implement proper error boundaries and user feedback
3. **Transaction Safety**: Keep transfer amounts and recipient details visible before submitting to Safe
4. **Accessibility**: Follow WCAG guidelines for UI components
