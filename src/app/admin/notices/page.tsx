import { connection } from "next/server";
import { Suspense } from "react";
import { deleteNoticeAction, saveNoticeAction } from "@/app/admin/notices/actions";
import MemberActionForm from "@/components/admin/MemberActionForm";
import { requireAdmin } from "@/lib/auth/admin";
import { shortDateKey } from "@/lib/date";
import { NOTICE_BODY_MAX, NOTICE_TITLE_MAX } from "@/lib/notices/limits";
import { getNotices, type Notice } from "@/lib/notices/repository";

export const metadata = { title: "공지 관리" };

const inputClass = "w-full rounded-md border border-line px-3 py-2 text-sm focus:border-accent focus:outline-none";
const labelClass = "mb-1 block text-sm font-bold";

// /admin/notices = 공지사항 등록/수정/삭제 (제목 배너는 관리자 공통 배너가 보여 줍니다)
export default function AdminNoticesPage() {
  return (
    <Suspense fallback={<p className="text-muted">불러오는 중…</p>}>
      <NoticeAdmin />
    </Suspense>
  );
}

// 제목, 내용, 상단 고정 입력칸 (등록과 수정이 같이 씁니다). key=id: 저장 후 DB의 현재 값이 보이게 합니다.
function NoticeFields({ notice }: { notice?: Notice }) {
  const suffix = notice ? `-${notice.id}` : "-new";
  return (
    <>
      <div>
        <label htmlFor={`title${suffix}`} className={labelClass}>
          제목
        </label>
        <input
          id={`title${suffix}`}
          name="title"
          type="text"
          required
          maxLength={NOTICE_TITLE_MAX}
          defaultValue={notice?.title}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor={`body${suffix}`} className={labelClass}>
          내용 <span className="font-normal text-muted">(줄바꿈은 입력한 그대로 보입니다)</span>
        </label>
        <textarea
          id={`body${suffix}`}
          name="body"
          rows={6}
          maxLength={NOTICE_BODY_MAX}
          defaultValue={notice?.body}
          className={inputClass}
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input name="pinned" type="checkbox" defaultChecked={notice?.pinned} />
        <span className="font-bold">상단 고정(필독)</span>
        <span className="text-muted">· 목록 맨 위에 나오고 &ldquo;필독&rdquo; 표시가 붙습니다</span>
      </label>
    </>
  );
}

async function NoticeAdmin() {
  await connection();
  await requireAdmin();

  let notices: Notice[] | null = null;
  try {
    notices = await getNotices(200);
  } catch (error) {
    console.error("[admin] 공지 조회 실패", error);
  }

  return (
    <div className="space-y-8">
      <section className="rounded-lg border border-line p-5">
        <h2 className="font-bold">새 공지 등록</h2>
        <div className="mt-4 max-w-2xl">
          <MemberActionForm action={saveNoticeAction.bind(null, null)} submitLabel="등록" pendingLabel="등록 중…">
            <NoticeFields />
          </MemberActionForm>
        </div>
      </section>

      <section>
        <h2 className="font-bold">등록된 공지{notices ? ` (${notices.length})` : ""}</h2>
        {notices === null ? (
          <p role="alert" className="mt-3 rounded-lg border border-line bg-surface p-6 text-center text-muted">
            공지를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.
          </p>
        ) : notices.length === 0 ? (
          <p className="mt-3 rounded-lg bg-surface p-6 text-center text-muted">등록된 공지가 없습니다.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
            {notices.map((n) => (
              <li key={n.id}>
                <details>
                  <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 hover:bg-surface">
                    <span className="flex min-w-0 items-center gap-2">
                      {n.pinned && <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold text-white">필독</span>}
                      <span className="truncate font-bold">{n.title}</span>
                    </span>
                    <span className="shrink-0 text-sm text-muted">{shortDateKey(n.createdAt)}</span>
                  </summary>
                  <div className="space-y-4 border-t border-line bg-surface px-4 py-4">
                    <div className="max-w-2xl">
                      <MemberActionForm
                        action={saveNoticeAction.bind(null, n.id)}
                        submitLabel="수정 저장"
                        pendingLabel="저장 중…"
                      >
                        <NoticeFields notice={n} />
                      </MemberActionForm>
                    </div>
                    <MemberActionForm
                      action={deleteNoticeAction.bind(null, n.id)}
                      submitLabel="삭제"
                      pendingLabel="삭제 중…"
                      confirmMessage={`"${n.title}" 공지를 삭제할까요?\n삭제하면 되돌릴 수 없습니다.`}
                      layout="inline"
                    />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
