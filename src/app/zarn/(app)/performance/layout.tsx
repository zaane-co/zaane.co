import {PerformanceData} from '@/components/zarn/Performance';
// Keeps one load of the numbers while moving between Performance pages.
export default function Layout({children}:{children:React.ReactNode}){return <PerformanceData>{children}</PerformanceData>;}
