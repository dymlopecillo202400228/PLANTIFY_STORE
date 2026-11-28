import {createContext,useContext,useState,useEffect,useCallback} from 'react';
import {useAuth} from './AuthContext';
import {useNetworkStatus} from './NetworkStatusContext';
import api from '../ApiClient/api';
const CartContext=createContext(null);
export function CartProvider({children}){
 const {user}=useAuth();const online=useNetworkStatus();const [items,setItems]=useState([]);const [loading,setLoading]=useState(false);
 const refresh=useCallback(async(signal)=>{if(!user||!online)return;setLoading(true);try{const {data}=await api.get('/cart',{signal});const body=data?.data??data;const rows=Array.isArray(body)?body:body?.items??body?.cart?.items??[];if(!signal?.aborted)setItems(rows);}catch(e){if(!signal?.aborted) console.warn('Cart refresh unavailable');}finally{if(!signal?.aborted)setLoading(false)}},[user,online]);
 useEffect(()=>{setItems([])},[user?.id]);
 useEffect(()=>{const controller=new AbortController();refresh(controller.signal);const update=()=>refresh(controller.signal);window.addEventListener('plantify:cart-updated',update);return()=>{controller.abort();window.removeEventListener('plantify:cart-updated',update)}},[refresh]);
 return <CartContext.Provider value={{items,loading,refresh}}>{children}</CartContext.Provider>;
}
export const useCart=()=>useContext(CartContext);
