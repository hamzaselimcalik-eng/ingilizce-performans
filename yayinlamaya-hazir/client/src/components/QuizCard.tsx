import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import type { QuizSummary } from "../../../shared/types.ts";
import { THEMES } from "../lib/modes.ts";
import { Icon } from "./icons.tsx";
import { Button } from "./ui.tsx";

export const visibilityLabel = { private: "Özel", unlisted: "Bağlantıyla", public: "Herkese açık" };

export function QuizCard({ quiz, onFavorite }: { quiz: QuizSummary; onFavorite?: (q: QuizSummary) => void }) {
  const navigate = useNavigate();
  return (
    <motion.article layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -5 }} className="glass flex flex-col overflow-hidden rounded-3xl">
      <Link to={`/quiz/${quiz.id}`} className={`relative block h-28 bg-gradient-to-br p-4 ${THEMES[quiz.theme]}`}>
        <span className="rounded-full bg-black/35 px-3 py-1 text-[11px] font-bold">{quiz.category}</span>
        <span className="absolute -right-3 -bottom-6 rotate-12 opacity-20"><Icon name="quiz" size={112} /></span>
        <span className="absolute bottom-3 left-4 text-xs font-bold">{quiz.questionCount} soru</span>
      </Link>
      {onFavorite && (
        <button type="button" onClick={() => onFavorite(quiz)} aria-pressed={quiz.favorite} aria-label={quiz.favorite ? "Kaydedilenlerden çıkar" : "Kaydet"}
          className={`absolute top-3 right-3 rounded-xl bg-black/40 p-2 ${quiz.favorite ? "text-amber-300" : "text-white"}`}>
          <Icon name="star" size={17} fill={quiz.favorite ? "currentColor" : "none"} />
        </button>
      )}
      <div className="flex flex-1 flex-col p-4">
        <Link to={`/quiz/${quiz.id}`}><h3 className="line-clamp-2 font-bold hover:text-violet-300">{quiz.title}</h3></Link>
        <p className="mt-1 line-clamp-2 text-sm text-muted">{quiz.description || "Açıklama eklenmemiş."}</p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-4">
          <span className="min-w-0 text-xs text-muted">
            <span className="block truncate font-bold text-white/80">{quiz.isOwner ? visibilityLabel[quiz.visibility] : quiz.ownerName}</span>
            {quiz.plays} kez oynandı
          </span>
          <Button size="sm" icon="play" onClick={() => navigate(`/play?quiz=${quiz.id}`)}>Oyna</Button>
        </div>
      </div>
    </motion.article>
  );
}
