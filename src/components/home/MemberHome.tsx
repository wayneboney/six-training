// 홈 화면의 "내 회원권" 카드와 "출석 현황" 카드. 로그인한 일반회원에게만 보입니다. (관리자, 로그인 전에는 아무것도 그리지 않음)
//   내 회원권: 회원권 이름, 남은 일수(D-N), 시작~종료 진행 막대
//   출석 현황: 이번 주 출석 일수(6일 중), 월~토 여섯 칸 타일, 연속 출석 주차, 이번 달 출석 일수
// 출석은 "출석한 날" 기준이라 하루에 수업을 여러 번 들어도 1회입니다.
import Link from "next/link";
import { connection } from "next/server";
import { getMyAttendanceDates } from "@/lib/attendance/repository";
import { getMemberIfSignedIn } from "@/lib/auth/member";
import { addDaysToKey, diffDays, parseDateKey, seoulTodayKey, shortDateKey } from "@/lib/date";
import { getMyMembership, type MyMembership } from "@/lib/membership/repository";

const DAY_LABELS = ["월", "화", "수", "목", "금", "토"]; // 일요일은 휴무라서 뺍니다

// 그 날짜가 속한 주의 월요일
function mondayOf(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  const dow = new Date(year, month, day).getDay(); // 0=일 ... 6=토
  return addDaysToKey(dateKey, -((dow + 6) % 7));
}

function MembershipCard({ membership, today }: { membership: MyMembership | null; today: string }) {
  if (!membership) {
    return (
      <div className="rounded-lg border border-line p-5">
        <p className="text-sm font-bold text-muted">내 회원권</p>
        <p className="mt-3 text-base">이용 중인 회원권이 없습니다.</p>
        <Link href="/me" className="mt-3 inline-block text-sm font-bold text-accent underline">
          내 정보에서 확인하기
        </Link>
      </div>
    );
  }

  const total = Math.max(1, diffDays(membership.startDate, membership.endDate) + 1); // 시작일~종료일 전체 일수
  const elapsed = Math.min(total, Math.max(0, diffDays(membership.startDate, today) + 1)); // 지금까지 지난 일수
  const percent = Math.round((elapsed / total) * 100);
  const notStarted = membership.startDate > today;

  return (
    <Link href="/me" className="block rounded-lg border border-line p-5 hover:bg-surface">
      <p className="text-sm font-bold text-muted">내 회원권</p>
      <div className="mt-2 flex items-end justify-between gap-3">
        <p className="min-w-0 truncate text-lg font-black">{membership.planName}</p>
        <p className="shrink-0 text-2xl font-black text-accent">
          {notStarted ? `${membership.startsInDays ?? diffDays(today, membership.startDate)}일 후 시작` : `D-${membership.daysLeft ?? diffDays(today, membership.endDate)}`}
        </p>
      </div>
      {membership.holdingUntil && (
        <p className="mt-1 text-sm font-bold text-accent">홀딩 중 · {shortDateKey(membership.holdingUntil)}까지</p>
      )}
      {/* 시작일 ~ 종료일 진행 막대 */}
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
        <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-sm text-muted">
        <span>{shortDateKey(membership.startDate)}</span>
        <span>{shortDateKey(membership.endDate)}</span>
      </div>
    </Link>
  );
}

// 이번 주 상태에 맞는 응원 문구
function weekMessage(count: number, streak: number): string {
  if (count >= 6) return "이번 주 6일 완주! 내일은 푹 쉬어요 🙌";
  if (count >= 3) return `${count}일 달렸어요. 이 페이스 그대로!`;
  if (count >= 1) return "좋은 시작이에요. 조금만 더!";
  return streak > 0 ? "이번 주 첫 출석을 기다리고 있어요" : "오늘부터 시작해 볼까요?";
}

// 출석 현황: "6일 운동하고 하루 쉬자"는 SIX의 뜻에 맞춰, 이번 주 월~토 6일을 여섯 칸 타일로 보여 줍니다.
//   출석한 날은 색이 채워지고 ✓, 오늘은 테두리, 지나간 빈 날은 연한 회색, 앞으로 올 날은 점선입니다.
function AttendanceCard({ dates, today }: { dates: string[]; today: string }) {
  const attended = new Set(dates);
  const thisMonday = mondayOf(today);

  // 한 주(월~일) 안에 출석한 날 수
  const countOfWeek = (monday: string): number => {
    let n = 0;
    for (let i = 0; i < 7; i++) {
      if (attended.has(addDaysToKey(monday, i))) n++;
    }
    return n;
  };

  // 연속 출석 주차: 이번 주부터 거꾸로 세어서 주마다 출석이 1번 이상이면 이어집니다.
  // 이번 주에 아직 출석이 없어도 끊긴 것으로 보지 않고(주가 끝나지 않았으므로) 지난주부터 셉니다.
  let streak = 0;
  for (let w = 0; w < 200; w++) {
    const has = countOfWeek(addDaysToKey(thisMonday, -7 * w)) > 0;
    if (has) {
      streak++;
    } else if (w > 0) {
      break;
    }
  }

  const thisWeekCount = countOfWeek(thisMonday);
  const monthPrefix = today.slice(0, 7); // "YYYY-MM"
  const monthCount = dates.filter((d) => d.startsWith(monthPrefix)).length;
  const days = DAY_LABELS.map((label, i) => {
    const date = addDaysToKey(thisMonday, i);
    return { label, date, dayNumber: parseDateKey(date).day, on: attended.has(date), isToday: date === today, future: date > today };
  });

  return (
    <div className="rounded-lg border border-line p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-bold tracking-widest text-accent">THIS WEEK</p>
        {/* 연속 출석 주차 */}
        <p
          className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${streak > 0 ? "bg-accent text-white" : "border border-line text-muted"}`}
        >
          {streak > 0 ? `🔥 ${streak}주 연속` : "연속 출석 0주"}
        </p>
      </div>

      <p className="mt-3 flex items-baseline gap-1.5">
        <span className="text-5xl font-black leading-none">{thisWeekCount}</span>
        <span className="text-lg font-bold text-muted">/ 6일</span>
      </p>
      <p className="mt-2 text-sm text-muted">{weekMessage(thisWeekCount, streak)}</p>

      {/* 월~토 여섯 칸 */}
      <ol className="mt-4 grid grid-cols-6 gap-1.5 sm:gap-2">
        {days.map((day) => (
          <li
            key={day.date}
            title={day.on ? `${day.date} 출석` : day.date}
            className={`flex aspect-[3/4] flex-col items-center justify-between rounded-xl py-2 text-xs ${
              day.on
                ? "bg-accent text-white"
                : day.future
                  ? "border border-dashed border-line text-muted"
                  : "bg-surface text-muted"
            } ${day.isToday ? "ring-2 ring-accent ring-offset-2 ring-offset-background" : ""}`}
          >
            <span className="font-bold">{day.label}</span>
            <span className="text-base font-black leading-none">{day.dayNumber}</span>
            <span aria-label={day.on ? "출석" : "미출석"} className="h-4 text-sm leading-none">
              {day.on ? "✓" : ""}
            </span>
          </li>
        ))}
      </ol>

      <p className="mt-4 text-sm">
        <span className="text-muted">이번 달 </span>
        <b>{monthCount}일</b> <span className="text-muted">출석</span>
      </p>
      <p className="mt-1 text-xs text-muted">하루에 수업을 여러 번 들어도 1일로 셉니다.</p>
    </div>
  );
}

export default async function MemberHome() {
  await connection(); // 로그인 정보와 오늘 날짜는 요청할 때마다 다름
  const member = await getMemberIfSignedIn();
  if (!member || member.role !== "member") {
    return null;
  }

  const today = seoulTodayKey();
  const [membership, dates] = await Promise.all([getMyMembership(member.userId), getMyAttendanceDates(500)]);

  return (
    <section aria-label="내 현황" className="border-t border-line">
      <div className="mx-auto max-w-5xl px-4 py-10">
        <p className="text-sm font-bold tracking-widest text-accent">MY SIX</p>
        <h2 className="mt-1 text-xl font-black sm:text-2xl">{member.name}님의 현황</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <MembershipCard membership={membership} today={today} />
          <AttendanceCard dates={dates} today={today} />
        </div>
      </div>
    </section>
  );
}
