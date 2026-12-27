// Logo bulat Kosan Mantan. alt kosong karena nama kafe selalu tertulis di sebelahnya.
export default function LogoKafe({ className = "" }) {
  return <img src="/logo-kosan-mantan.png" alt="" className={`shrink-0 rounded-full ring-1 ring-kmc-acc/60 ${className}`} />;
}
