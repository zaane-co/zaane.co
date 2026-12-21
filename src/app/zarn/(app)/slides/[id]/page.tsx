import SlidesPage from '@/components/zarn/SlidesPage';
export default async function Page({params}:{params:Promise<{id:string}>}){const {id}=await params;return <SlidesPage key={id} id={id}/>;}
