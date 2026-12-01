import {PersonPerformance} from '@/components/zarn/Performance';
export default async function Page({params}:{params:Promise<{id:string}>}){const {id}=await params;return <PersonPerformance id={id}/>;}
