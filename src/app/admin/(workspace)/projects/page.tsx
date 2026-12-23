import CollectionPage from '../[collection]/page';

// The projects list is the shared collection list; this folder only exists so new/[id] get their own pages.
export default function Page({searchParams}:{searchParams:Promise<{page?:string;open?:string}>}){
 return <CollectionPage params={Promise.resolve({collection:'projects'})} searchParams={searchParams}/>;
}
