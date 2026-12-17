import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "./internal/Field";

export default function PasswordInput(props) {
  const [lihat, setLihat] = useState(false);
  return (
    <div className="relative">
      <Input type={lihat ? "text" : "password"} className="pr-11" {...props} />
      <button
        type="button"
        onClick={() => setLihat((v) => !v)}
        className={`absolute right-3 text-kmc-muted2 hover:text-white cursor-pointer ${props.label ? "top-[34px]" : "top-2.5"}`}
        aria-label={lihat ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
      >
        {lihat ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}
