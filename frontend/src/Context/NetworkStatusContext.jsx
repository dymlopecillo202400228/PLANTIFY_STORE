import { createContext, useContext } from 'react';
import useOnlineStatus from '../hooks/useOnlineStatus';
const NetworkContext = createContext(true);
export function NetworkStatusProvider({children}) { return <NetworkContext.Provider value={useOnlineStatus()}>{children}</NetworkContext.Provider>; }
export const useNetworkStatus = () => useContext(NetworkContext);
