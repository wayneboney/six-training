// 홈 화면의 "공지사항" 최근 목록. 회원권이 유효한 회원과 관리자에게만 보입니다.
// 공지가 없거나 조회에 실패하면 아무것도 그리지 않아서 홈 화면은 그대로입니다.
import Link from "next/link";
import { connection } from "next/server";
import { getMemberIfSignedIn, hasContentAccess } from "@/lib/auth/member";
import { shortDateKey } from "@/lib/date";
import { getNotices, type Notice } from "@/lib/notices/repository";

const SHOW_MAX = 4;

export default async function LatestNotices() {
  await connection();
  const member = await getMemberIfSignedIn();
  if (!member || !(await hasContentAccess(member.userId))) {
    return null;
  }

  let notices: Notice[] = [];
  try {
    notices = await getNotices(SHOW_MAX);
  } catch (error) {
    console.error("[home] 공지 조회 실패 (홈 화면은 그대로 표시)", error);
    return null;
  }
  if (notices.length === 0) {
    return null;
  }

  return (
    <section aria-label="공지사항" className="border-t border-line">
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold tracking-widest text-accent">NOTICE</p>
            <h2 className="mt-1 text-xl font-black sm:text-2xl">공지사항</h2>
          </div>
          <Link href="/notices" className="shrink-0 text-sm font-bold text-muted hover:text-accent">
            더보기 →
          </Link>
        </div>
        <ul className="mt-4 divide-y divide-line">
          {notices.map((n) => (
            <li key={n.id}>
              {/* 누르면 공지사항 화면에서 그 공지가 펼쳐집니다 */}
              <Link href={`/notices?open=${n.id}#notice-${n.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-accent">
                <span className="flex min-w-0 items-center gap-2">
                  {n.pinned && <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold text-white">필독</span>}
                  <span className="truncate">{n.title}</span>
                </span>
                <span className="shrink-0 text-sm text-muted">{shortDateKey(n.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
