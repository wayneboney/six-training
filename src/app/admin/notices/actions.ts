// 공지사항 관리 Server Action. 순서: ① 관리자 확인 → ② 입력값 검증 → ③ DB 함수 호출 → ④ 화면 갱신
// 제목/내용 길이 같은 최종 규칙은 DB 함수가 한 번 더 확인합니다.
"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { NOTICE_BODY_MAX, NOTICE_TITLE_MAX } from "@/lib/notices/limits";
import { toFailure, type ActionResult } from "@/lib/members/rpc-error";
import { parseBigintId } from "@/lib/members/validation";
import { createAuthSupabase } from "@/lib/supabase/auth";

export type NoticeActionState = ActionResult | undefined;

const BAD_REQUEST: NoticeActionState = {
  ok: false,
  message: "잘못된 요청입니다. 화면을 새로고침한 뒤 다시 시도해 주세요.",
};

function refresh() {
  revalidatePath("/admin/notices");
  revalidatePath("/notices");
  revalidatePath("/");
}

// 공지 등록(noticeId가 비어 있음) 또는 수정
export async function saveNoticeAction(
  noticeId: number | null,
  _prev: NoticeActionState,
  formData: FormData,
): Promise<NoticeActionState> {
  await requireAdmin();
  const id = noticeId === null ? null : parseBigintId(noticeId);
  if (noticeId !== null && id === null) {
    return BAD_REQUEST;
  }

  const title = typeof formData.get("title") === "string" ? (formData.get("title") as string).trim() : "";
  const body = typeof formData.get("body") === "string" ? (formData.get("body") as string).replace(/\r\n/g, "\n").trim() : "";
  const pinned = formData.get("pinned") === "on";
  if (title.length < 1 || title.length > NOTICE_TITLE_MAX) {
    return { ok: false, message: `제목은 1~${NOTICE_TITLE_MAX}자로 입력해 주세요.` };
  }
  if (body.length > NOTICE_BODY_MAX) {
    return { ok: false, message: `내용은 ${NOTICE_BODY_MAX}자 이하로 입력해 주세요.` };
  }

  const supabase = await createAuthSupabase();
  const { error } = await supabase.rpc("admin_save_notice", {
    p_id: id,
    p_title: title,
    p_body: body,
    p_pinned: pinned,
  });
  if (error) {
    return toFailure(error, "공지 저장");
  }
  refresh();
  return { ok: true, message: id === null ? "공지를 등록했습니다." : "공지를 수정했습니다." };
}

// 공지 삭제 (되돌릴 수 없음. 확인은 화면의 삭제 확인창에서 합니다)
export async function deleteNoticeAction(noticeId: number): Promise<NoticeActionState> {
  await requireAdmin();
  const id = parseBigintId(noticeId);
  if (id === null) {
    return BAD_REQUEST;
  }

  const supabase = await createAuthSupabase();
  const { error } = await supabase.rpc("admin_delete_notice", { p_id: id });
  if (error) {
    return toFailure(error, "공지 삭제");
  }
  refresh();
  return { ok: true, message: "공지를 삭제했습니다." };
}
