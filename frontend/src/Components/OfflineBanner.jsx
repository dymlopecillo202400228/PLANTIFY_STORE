import { useNetworkStatus } from '../Context/NetworkStatusContext';
export default function OfflineBanner() { return useNetworkStatus() ? null : <div className="pwa-offline" role="status">Offline mode — browse saved products and cart. Login, checkout and AI require internet.</div>; }
