import { connection } from "next/server";
import { Suspense } from "react";
import PageBanner from "@/components/PageBanner";
import { requireContentAccess } from "@/lib/auth/member";
import { shortDateKey } from "@/lib/date";
import { getNotices, type Notice } from "@/lib/notices/repository";

export const metadata = { title: "공지사항" };

// /notices  (회원권이 유효한 회원과 관리자 전용)   ?open=번호 로 들어오면 그 공지가 펼쳐진 채로 보입니다.
export default function NoticesPage(props: PageProps<"/notices">) {
  return (
    <>
      <PageBanner eyebrow="NOTICE" title="공지사항" description="박스의 새 소식과 안내를 확인하세요." />
      <div className="mx-auto w-full max-w-3xl px-4 py-12">
        <Suspense fallback={<p className="text-muted">불러오는 중…</p>}>
          <NoticeList searchParams={props.searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function NoticeList({ searchParams }: { searchParams: PageProps<"/notices">["searchParams"] }) {
  await connection();
  await requireContentAccess(); // 로그인 안 했으면 /login, 회원권이 유효하지 않으면 /me 로 이동

  const query = await searchParams;
  const openId = Number(typeof query.open === "string" ? query.open : "");

  let notices: Notice[] | null = null;
  try {
    notices = await getNotices();
  } catch (error) {
    console.error("[notices] 공지 조회 실패", error);
  }

  if (notices === null) {
    return (
      <div role="alert" className="rounded-lg border border-line bg-surface p-8 text-center">
        <p className="font-bold">공지사항을 불러오지 못했습니다.</p>
        <p className="mt-2 text-sm text-muted">잠시 후 다시 시도해 주세요.</p>
      </div>
    );
  }
  if (notices.length === 0) {
    return <p className="rounded-lg bg-surface p-8 text-center text-muted">등록된 공지가 없습니다.</p>;
  }

  return (
    <ul className="divide-y divide-line rounded-lg border border-line">
      {notices.map((n) => (
        <li key={n.id} id={`notice-${n.id}`} className="scroll-mt-24">
          {/* 제목을 누르면 내용이 펼쳐집니다. (줄바꿈은 입력한 그대로) */}
          <details open={n.id === openId} className="group">
            <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 hover:bg-surface">
              <span className="flex min-w-0 items-center gap-2">
                {n.pinned && <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold text-white">필독</span>}
                <span className="truncate font-bold">{n.title}</span>
              </span>
              <span className="shrink-0 text-sm text-muted">{shortDateKey(n.createdAt)}</span>
            </summary>
            <div className="whitespace-pre-line border-t border-line bg-surface px-4 py-4 text-sm leading-relaxed">
              {n.body || "(내용 없음)"}
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
