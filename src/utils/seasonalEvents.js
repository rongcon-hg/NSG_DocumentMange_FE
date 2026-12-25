export const TET_PRESET_KEYS = [
  "tet_crimson_gold",
  "tet_golden_apricot",
  "tet_peach_blossom",
];

export const HOLIDAY_PRESET_KEYS = [
  "holiday_christmas",
  "holiday_new_year",
  "holiday_womens_day",
  "holiday_national_day",
  "holiday_teachers_day",
];

export const isTetThemePreset = (presetKey) =>
  TET_PRESET_KEYS.includes(String(presetKey || ""));

export const isFestiveThemePreset = (presetKey) =>
  isTetThemePreset(presetKey) || HOLIDAY_PRESET_KEYS.includes(String(presetKey || ""));

export const getThemeDecorationType = (presetKey) => {
  const key = String(presetKey || "");
  if (isTetThemePreset(key)) return "tet";
  if (key === "holiday_christmas") return "christmas";
  if (key === "holiday_new_year") return "new_year";
  if (key === "holiday_womens_day") return "floral";
  if (key === "holiday_national_day") return "national";
  if (key === "holiday_teachers_day") return "teachers";
  return null;
};

// Mùng 1 Tết Nguyên Đán (Dương lịch) các năm 2025 - 2032
const LUNAR_TET_DATES = {
  2025: [1, 29],
  2026: [2, 17],
  2027: [2, 6],
  2028: [1, 26],
  2029: [2, 13],
  2030: [2, 3],
  2031: [1, 23],
  2032: [2, 11],
};

// Giỗ Tổ Hùng Vương 10/3 Âm lịch (Dương lịch) các năm 2025 - 2032
const HUNG_KINGS_DATES = {
  2025: [4, 7],
  2026: [4, 26],
  2027: [4, 16],
  2028: [4, 4],
  2029: [4, 23],
  2030: [4, 12],
  2031: [5, 1],
  2032: [4, 19],
};

const isWithinDayWindow = (date, month, day, daysBefore = 0, daysAfter = 0) => {
  const target = new Date(date.getFullYear(), month - 1, day);
  const current = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((current.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));
  return diffDays >= -daysBefore && diffDays <= daysAfter;
};

/**
 * Xác định sự kiện / ngày lễ Việt Nam & Quốc tế theo ngày hiện tại
 */
export const getCurrentSeasonalEvent = (now = new Date()) => {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();

  // 1. Tết Nguyên Đán (10 ngày trước Tết -> Mùng 8 Tết)
  const tetTuple = LUNAR_TET_DATES[year];
  if (tetTuple && isWithinDayWindow(now, tetTuple[0], tetTuple[1], 10, 7)) {
    return {
      key: "tet_nguyen_dan",
      themeType: "tet",
      badge: "🏮 TẾT CỔ TRUYỀN VIỆT NAM",
      emojiLeft: "🏮",
      emojiRight: "🌼",
      title: "Chúc Mừng Năm Mới — An Khang Thịnh Vượng",
      subtitle:
        "Kính chúc Quý Thầy/Cô và Cán bộ năm mới dồi dào sức khỏe, hạnh phúc, vạn sự như ý. Bạn có thể bật bộ màu Tết bên dưới để trang trí giao diện làm việc.",
      gradient: "linear-gradient(120deg, #7f1d1d 0%, #b91c1c 45%, #dc2626 75%, #b45309 100%)",
      suggestedPreset: "tet_crimson_gold",
      suggestedPresetLabel: "🏮 Bật giao diện Tết Đỏ Lộc Xuân",
    };
  }

  // 2. Giáng Sinh / Noel (20/12 - 26/12)
  if (month === 12 && day >= 20 && day <= 26) {
    return {
      key: "christmas",
      themeType: "christmas",
      badge: "🎄 MERRY CHRISTMAS • GIÁNG SINH AN LÀNH",
      emojiLeft: "🎄",
      emojiRight: "❄️",
      title: "Chúc Mừng Giáng Sinh — An Lành & Ấm Áp",
      subtitle:
        "Kính chúc Quý Thầy/Cô và Cán bộ một mùa Giáng sinh an lành, hạnh phúc bên gia đình và đồng nghiệp.",
      gradient: "linear-gradient(120deg, #064e3b 0%, #047857 45%, #b91c1c 85%, #991b1b 100%)",
      suggestedPreset: "holiday_christmas",
      suggestedPresetLabel: "🎄 Bật chủ đề Giáng Sinh An Lành",
    };
  }

  // 3. Tết Dương Lịch / Tết Tây (27/12 - 05/01)
  if ((month === 12 && day >= 27) || (month === 1 && day <= 5)) {
    const newYear = month === 12 ? year + 1 : year;
    return {
      key: "new_year",
      themeType: "new_year",
      badge: `🎆 HAPPY NEW YEAR ${newYear} • TẾT DƯƠNG LỊCH`,
      emojiLeft: "🎆",
      emojiRight: "✨",
      title: `Chào Đón Năm Mới ${newYear} — Khởi Đầu Rực Rỡ`,
      subtitle: `Chúc Quý Thầy/Cô và Cán bộ bước sang năm ${newYear} tràn đầy năng lượng, bứt phá và thành công.`,
      gradient: "linear-gradient(120deg, #1e1b4b 0%, #312e81 45%, #4f46e5 75%, #b45309 100%)",
      suggestedPreset: "holiday_new_year",
      suggestedPresetLabel: "🎆 Bật chủ đề Chào Năm Mới",
    };
  }

  // 4. Ngày Thầy thuốc Việt Nam (26/02 - 28/02)
  if (month === 2 && day >= 26 && day <= 28) {
    return {
      key: "doctors_day",
      themeType: "celebration",
      badge: "⚕️ NGÀY THẦY THUỐC VIỆT NAM 27/02",
      emojiLeft: "💐",
      emojiRight: "🩺",
      title: "Chào Mừng Ngày Thầy Thuốc Việt Nam 27/02",
      subtitle:
        "Tri ân những cống hiến thầm lặng của đội ngũ y bác sĩ và giảng viên khối ngành Sức khỏe.",
      gradient: "linear-gradient(120deg, #134e4a 0%, #0f766e 50%, #0284c7 100%)",
      suggestedPreset: "teal_ocean",
      suggestedPresetLabel: "💐 Bật giao diện Xanh Mòng Két",
    };
  }

  // 5. Ngày Quốc tế Phụ nữ (06/03 - 09/03)
  if (month === 3 && day >= 6 && day <= 9) {
    return {
      key: "womens_day",
      themeType: "floral",
      badge: "💐 QUỐC TẾ PHỤ NỮ 08/03",
      emojiLeft: "🌷",
      emojiRight: "💐",
      title: "Chúc Mừng Ngày Quốc Tế Phụ Nữ 08/03",
      subtitle:
        "Kính chúc các Nữ Cán bộ, Giảng viên luôn xinh đẹp, rạng rỡ, hạnh phúc và thành công trong công việc lẫn cuộc sống.",
      gradient: "linear-gradient(120deg, #831843 0%, #be185d 50%, #db2777 85%, #f43f5e 100%)",
      suggestedPreset: "holiday_womens_day",
      suggestedPresetLabel: "🌷 Bật chủ đề Sắc Hồng 08/3",
    };
  }

  // 6. Giỗ Tổ Hùng Vương (10/3 Âm lịch)
  const hungTuple = HUNG_KINGS_DATES[year];
  if (hungTuple && isWithinDayWindow(now, hungTuple[0], hungTuple[1], 2, 1)) {
    return {
      key: "hung_kings",
      themeType: "national",
      badge: "🇻🇳 GIỖ TỔ HÙNG VƯƠNG (MÙNG 10/3 ÂM LỊCH)",
      emojiLeft: "🇻🇳",
      emojiRight: "🪷",
      title: "Giỗ Tổ Hùng Vương — Uống Nước Nhớ Nguồn",
      subtitle:
        "Tưởng nhớ công đức các Vua Hùng đã có công dựng nước, giữ nước. Chúc Quý Thầy/Cô kỳ nghỉ lễ bình an.",
      gradient: "linear-gradient(120deg, #7f1d1d 0%, #991b1b 50%, #b45309 100%)",
      suggestedPreset: "tet_golden_apricot",
      suggestedPresetLabel: "🪷 Bật giao diện Vàng Kim",
    };
  }

  // 7. Đại lễ 30/04 - 01/05 (28/04 - 02/05)
  if ((month === 4 && day >= 28) || (month === 5 && day <= 2)) {
    return {
      key: "reunification_labor",
      themeType: "national",
      badge: "🇻🇳 KỶ NIỆM 30/04 & QUỐC TẾ LAO ĐỘNG 01/05",
      emojiLeft: "🇻🇳",
      emojiRight: "⭐",
      title: "Chào Mừng Đại Lễ 30/04 — 01/05",
      subtitle:
        "Chào mừng Ngày Giải phóng miền Nam, thống nhất đất nước và Ngày Quốc tế Lao động 01/05.",
      gradient: "linear-gradient(120deg, #7f1d1d 0%, #b91c1c 55%, #b45309 100%)",
      suggestedPreset: "holiday_national_day",
      suggestedPresetLabel: "🇻🇳 Bật chủ đề Đỏ Sao Vàng",
    };
  }

  // 8. Quốc khánh 02/09 (30/08 - 03/09)
  if ((month === 8 && day >= 30) || (month === 9 && day <= 3)) {
    return {
      key: "national_day",
      themeType: "national",
      badge: "🇻🇳 QUỐC KHÁNH NƯỚC CHXHCN VIỆT NAM 02/09",
      emojiLeft: "🇻🇳",
      emojiRight: "⭐",
      title: "Chào Mừng Ngày Quốc Khánh 02/09",
      subtitle:
        "Kỷ niệm Ngày Quốc khánh nước Cộng hòa Xã hội Chủ nghĩa Việt Nam. Chúc Quý Thầy/Cô kỳ nghỉ lễ vui vẻ, an toàn.",
      gradient: "linear-gradient(120deg, #991b1b 0%, #dc2626 55%, #d97706 100%)",
      suggestedPreset: "holiday_national_day",
      suggestedPresetLabel: "🇻🇳 Bật chủ đề Đỏ Sao Vàng",
    };
  }

  // 9. Ngày Phụ nữ Việt Nam (18/10 - 21/10)
  if (month === 10 && day >= 18 && day <= 21) {
    return {
      key: "vn_womens_day",
      themeType: "floral",
      badge: "🌸 NGÀY PHỤ NỮ VIỆT NAM 20/10",
      emojiLeft: "🌸",
      emojiRight: "💐",
      title: "Chúc Mừng Ngày Phụ Nữ Việt Nam 20/10",
      subtitle:
        "Gửi lời chúc tốt đẹp nhất tới toàn thể Nữ Cán bộ, Giảng viên — luôn tự tin, tỏa sáng và hạnh phúc.",
      gradient: "linear-gradient(120deg, #831843 0%, #be185d 50%, #db2777 100%)",
      suggestedPreset: "holiday_womens_day",
      suggestedPresetLabel: "🌸 Bật chủ đề Sắc Hồng 20/10",
    };
  }

  // 10. Ngày Nhà giáo Việt Nam (15/11 - 21/11)
  if (month === 11 && day >= 15 && day <= 21) {
    return {
      key: "teachers_day",
      themeType: "teachers",
      badge: "🎓 NGÀY NHÀ GIÁO VIỆT NAM 20/11",
      emojiLeft: "🎓",
      emojiRight: "📚",
      title: "Tri Ân Ngày Nhà Giáo Việt Nam 20/11",
      subtitle:
        "Kính chúc Quý Thầy/Cô luôn giữ vững ngọn lửa nhiệt huyết, sức khỏe dồi dào và gặt hái nhiều thành công trong sự nghiệp trồng người.",
      gradient: "linear-gradient(120deg, #1e3a8a 0%, #1d4ed8 50%, #b45309 100%)",
      suggestedPreset: "holiday_teachers_day",
      suggestedPresetLabel: "🎓 Bật chủ đề Tri Ân 20/11",
    };
  }

  // Mặc định ngày thường
  return {
    key: "regular",
    themeType: "regular",
    badge: "✨ HỆ THỐNG VĂN PHÒNG SỐ NSG-OFFICE",
    emojiLeft: "🌟",
    emojiRight: "💼",
    title: "Chúc Một Ngày Làm Việc Hiệu Quả & Nhiều Năng Lượng",
    subtitle:
      "Bạn có thể cá nhân hóa màu sắc Header & Menu bên dưới theo sở thích hoặc trải nghiệm các bộ màu lễ hội.",
    gradient: "linear-gradient(120deg, #0f172a 0%, #1e3a8a 55%, #0369a1 100%)",
    suggestedPreset: "blue_ocean",
    suggestedPresetLabel: "✨ Dùng giao diện Xanh Đại Dương",
  };
};

/**
 * Tính thông tin đếm ngược ngày lễ sắp tới (trong vòng maxDays ngày, mặc định 30 ngày)
 * hoặc thông báo ngày lễ đang diễn ra. Trả về null nếu không có lễ trong 30 ngày tới.
 */
export const getHolidayCountdownInfo = (now = new Date(), maxDays = 30) => {
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const years = [now.getFullYear(), now.getFullYear() + 1];
  const holidays = [];

  years.forEach((yr) => {
    holidays.push(
      {
        name: `Tết Dương Lịch ${yr}`,
        emoji: "🎆",
        start: new Date(yr, 0, 1),
        end: new Date(yr, 0, 1),
        gradient: "linear-gradient(135deg, #312e81 0%, #4f46e5 65%, #b45309 100%)",
      },
      {
        name: "Ngày Thầy thuốc VN",
        emoji: "💐",
        start: new Date(yr, 1, 27),
        end: new Date(yr, 1, 27),
        gradient: "linear-gradient(135deg, #0f766e 0%, #0284c7 100%)",
      },
      {
        name: "Quốc tế Phụ nữ 08/3",
        emoji: "🌷",
        start: new Date(yr, 2, 8),
        end: new Date(yr, 2, 8),
        gradient: "linear-gradient(135deg, #be185d 0%, #f43f5e 100%)",
      },
      {
        name: "Giải phóng MN & 01/5",
        emoji: "🇻🇳",
        start: new Date(yr, 3, 30),
        end: new Date(yr, 4, 1),
        gradient: "linear-gradient(135deg, #991b1b 0%, #dc2626 65%, #b45309 100%)",
      },
      {
        name: "Quốc khánh 02/9",
        emoji: "🇻🇳",
        start: new Date(yr, 8, 2),
        end: new Date(yr, 8, 2),
        gradient: "linear-gradient(135deg, #991b1b 0%, #dc2626 65%, #d97706 100%)",
      },
      {
        name: "Phụ nữ Việt Nam 20/10",
        emoji: "🌸",
        start: new Date(yr, 9, 20),
        end: new Date(yr, 9, 20),
        gradient: "linear-gradient(135deg, #9d174d 0%, #ec4899 100%)",
      },
      {
        name: "Nhà giáo Việt Nam 20/11",
        emoji: "🎓",
        start: new Date(yr, 10, 20),
        end: new Date(yr, 10, 20),
        gradient: "linear-gradient(135deg, #1e3a8a 0%, #2563eb 60%, #b45309 100%)",
      },
      {
        name: "Giáng Sinh An Lành",
        emoji: "🎄",
        start: new Date(yr, 11, 24),
        end: new Date(yr, 11, 25),
        gradient: "linear-gradient(135deg, #065f46 0%, #059669 55%, #b91c1c 100%)",
      }
    );

    const tet = LUNAR_TET_DATES[yr];
    if (tet) {
      const tetStart = new Date(yr, tet[0] - 1, tet[1]);
      const tetEnd = new Date(yr, tet[0] - 1, tet[1] + 2);
      holidays.push({
        name: `Tết Nguyên Đán ${yr}`,
        emoji: "🏮",
        start: tetStart,
        end: tetEnd,
        gradient: "linear-gradient(135deg, #991b1b 0%, #dc2626 60%, #d97706 100%)",
      });
    }

    const hung = HUNG_KINGS_DATES[yr];
    if (hung) {
      const hungDate = new Date(yr, hung[0] - 1, hung[1]);
      holidays.push({
        name: "Giỗ Tổ Hùng Vương",
        emoji: "🪷",
        start: hungDate,
        end: hungDate,
        gradient: "linear-gradient(135deg, #7f1d1d 0%, #b45309 100%)",
      });
    }
  });

  // 1. Ưu tiên kiểm tra ngày lễ đang diễn ra hôm nay
  for (const h of holidays) {
    if (todayStart >= h.start && todayStart <= h.end) {
      return {
        status: "ACTIVE",
        name: h.name,
        emoji: h.emoji,
        gradient: h.gradient,
        daysLeft: 0,
        targetDateStr: `${String(h.start.getDate()).padStart(2, "0")}/${String(h.start.getMonth() + 1).padStart(2, "0")}`,
      };
    }
  }

  // 2. Tìm ngày lễ sắp tới trong phạm vi maxDays (30 ngày)
  let nearest = null;
  for (const h of holidays) {
    const diffDays = Math.round((h.start.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays >= 1 && diffDays <= maxDays) {
      if (!nearest || diffDays < nearest.daysLeft) {
        nearest = {
          status: "COUNTDOWN",
          name: h.name,
          emoji: h.emoji,
          gradient: h.gradient,
          daysLeft: diffDays,
          targetDateStr: `${String(h.start.getDate()).padStart(2, "0")}/${String(h.start.getMonth() + 1).padStart(2, "0")}`,
        };
      }
    }
  }

  return nearest;
};
