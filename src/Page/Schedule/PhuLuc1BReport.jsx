import React, { useMemo } from 'react';
import { Button, Input, Radio, Tag, Modal, Timeline, Empty, Tooltip, Popconfirm, Select } from 'antd';
import {
  CheckCircleOutlined,
  ReloadOutlined,
  SendOutlined,
  SaveOutlined,
  HistoryOutlined,
  AuditOutlined,
  ClockCircleOutlined,
  RollbackOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { PL1B_SECTIONS, PL1B_MAX_SCORE_A, getRankByScore, resolveEffectiveRank } from './pl1bConstants';

const API_URL = import.meta.env.VITE_API_URL || '';

const PL1B_RANK_LABELS = {
  XS: 'Hoàn thành xuất sắc nhiệm vụ',
  T: 'Hoàn thành tốt nhiệm vụ',
  HTNV: 'Hoàn thành nhiệm vụ',
  KHT: 'Không hoàn thành nhiệm vụ',
};

const ACTION_CONFIG = {
  SAVE_DRAFT: { label: 'Lưu nháp', color: 'default' },
  SUBMIT: { label: 'Gửi duyệt', color: 'processing' },
  UPDATE_AND_APPROVE: { label: 'Cập nhật & Duyệt', color: 'success' },
  UNDO_APPROVE: { label: 'Hoàn tác duyệt', color: 'warning' },
};

/**
 * Modal hiển thị Lịch sử thao tác & thay đổi trên Phụ lục 1B
 */
export function PhuLuc1BHistoryModal({ open, onClose, history = [], targetUserName = '' }) {
  const orderedHistory = useMemo(() => {
    return [...(Array.isArray(history) ? history : [])].reverse();
  }, [history]);

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={[
        <Button key="close" type="primary" onClick={onClose}>
          Đóng
        </Button>,
      ]}
      width={760}
      title={
        <div className="flex items-center gap-2 text-blue-900 font-bold">
          <HistoryOutlined />
          <span>Lịch sử thao tác Phụ lục 1B {targetUserName ? `- ${targetUserName}` : ''}</span>
        </div>
      }
    >
      {orderedHistory.length === 0 ? (
        <div className="py-10">
          <Empty description="Chưa có lịch sử lưu trữ hoặc gửi duyệt cho kỳ đánh giá này." />
        </div>
      ) : (
        <div className="max-h-[65vh] overflow-y-auto pr-2 pt-3">
          <Timeline
            items={orderedHistory.map((item, idx) => {
              const cfg = ACTION_CONFIG[item.action] || { label: item.action, color: 'blue' };
              const actorName = item.actor?.name || item.actorName || 'Hệ thống';
              const timeStr = item.createdAt ? dayjs(item.createdAt).format('DD/MM/YYYY HH:mm:ss') : '';
              return {
                key: item._id || idx,
                color:
                  item.action === 'UPDATE_AND_APPROVE'
                    ? 'green'
                    : item.action === 'UNDO_APPROVE'
                    ? 'orange'
                    : item.action === 'SUBMIT'
                    ? 'blue'
                    : 'gray',
                children: (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Tag color={cfg.color} className="m-0 font-semibold">
                          {cfg.label}
                        </Tag>
                        <span className="font-semibold text-slate-800 text-xs sm:text-sm">
                          {actorName}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <ClockCircleOutlined /> {timeStr}
                      </span>
                    </div>

                    {item.summary && (
                      <div className="text-xs sm:text-sm text-slate-700 font-medium">{item.summary}</div>
                    )}

                    {Array.isArray(item.changes) && item.changes.length > 0 && (
                      <div className="bg-white border border-slate-200 rounded p-2 space-y-1 text-xs">
                        <div className="font-semibold text-slate-600 mb-1">Chi tiết thay đổi:</div>
                        {item.changes.map((chg, cIdx) => (
                          <div key={cIdx} className="flex flex-wrap items-baseline gap-1.5 leading-relaxed">
                            <span className="font-semibold text-slate-700">{chg.label}:</span>
                            {chg.oldValue ? (
                              <>
                                <span className="line-through text-red-500 bg-red-50 px-1 rounded">
                                  {chg.oldValue}
                                </span>
                                <span className="text-slate-400">→</span>
                              </>
                            ) : null}
                            <span className="text-emerald-700 font-medium bg-emerald-50 px-1 rounded">
                              {chg.newValue}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ),
              };
            })}
          />
        </div>
      )}
    </Modal>
  );
}

/**
 * Thanh công cụ Tiện ích & Cấu hình Phụ lục 1B (Hiển thị bên ngoài giấy in)
 */
export function PhuLuc1BToolbar({
  pl1bState,
  userRecord,
  onChangeState,
  onSelectAllMax,
  onResetScores,
  onSaveDraft,
  onSubmitForApproval,
  onApprove,
  onUndoApprove,
  onOpenHistory,
  canApprove = false,
  isManagerOrAdmin = false,
  isLockedForUser = false,
  requiresBghReviewer = false,
  bghUsers = [],
  submitting = false,
  approving = false,
  undoing = false,
  totalScoreA,
  kpiScore70,
  bonusScore,
  finalTotalScore,
}) {
  const activeRank = resolveEffectiveRank(pl1bState, finalTotalScore);

  const status = pl1bState?.status || 'DRAFT';
  const historyCount = Array.isArray(pl1bState?.history) ? pl1bState.history.length : 0;
  const userObj = userRecord?.user || {};

  const effectiveDob = pl1bState?.dob !== undefined ? pl1bState.dob : (userObj.birthDate || '');
  const effectiveParty = pl1bState?.partyRole !== undefined ? pl1bState.partyRole : (userObj.partyPosition || '');
  const effectiveUnion = pl1bState?.unionRole !== undefined ? pl1bState.unionRole : (userObj.unionPosition || '');

  const missingDbFields = [];
  if (!String(userObj.birthDate || '').trim()) missingDbFields.push('Ngày sinh');
  if (!String(userObj.partyPosition || '').trim()) missingDbFields.push('Chức vụ Đảng');
  if (!String(userObj.unionPosition || '').trim()) missingDbFields.push('Chức vụ đoàn thể');

  return (
    <div className="bg-white p-4 rounded-xl border border-blue-200 shadow-sm space-y-3 text-slate-800">
      {/* Hàng 1: Tiêu đề, Trạng thái & Điểm tổng */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-gray-100">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-xs sm:text-sm text-blue-900">Tiện ích Phụ lục 1B:</span>
          {status === 'APPROVED' ? (
            <Tag color="success" icon={<CheckCircleOutlined />} className="m-0 font-semibold text-xs">
              Đã duyệt
              {pl1bState?.approvedBy?.name ? ` (${pl1bState.approvedBy.name})` : ''}
              {pl1bState?.approvedAt ? ` - ${dayjs(pl1bState.approvedAt).format('DD/MM HH:mm')}` : ''}
            </Tag>
          ) : status === 'SUBMITTED' ? (
            <Tag color="processing" icon={<ClockCircleOutlined />} className="m-0 font-semibold text-xs">
              Chờ duyệt
              {pl1bState?.submittedAt ? ` (${dayjs(pl1bState.submittedAt).format('DD/MM HH:mm')})` : ''}
            </Tag>
          ) : (
            <Tag color="default" className="m-0 font-medium text-xs">
              Chưa gửi duyệt
            </Tag>
          )}
          {pl1bState?.reviewer?.name && (
            <Tag color="cyan" className="m-0 font-medium text-xs">
              BGH duyệt: {pl1bState.reviewer.name}
            </Tag>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
          <Tag color="green" className="font-semibold text-xs py-0.5 m-0">
            Điểm chung (A): {totalScoreA} / 30đ
          </Tag>
          <Tag color="blue" className="font-semibold text-xs py-0.5 m-0">
            Điểm KPI (B): {kpiScore70} / 70đ
          </Tag>
          {bonusScore > 0 && (
            <Tag color="gold" className="font-semibold text-xs py-0.5 m-0">
              Thưởng (C): +{bonusScore}đ
            </Tag>
          )}
          <Tag color="purple" className="font-bold text-xs sm:text-sm py-0.5 m-0">
            TỔNG: {finalTotalScore} / 100đ
          </Tag>
        </div>
      </div>

      {/* Hàng 2: Nút chấm nhanh & Nút quy trình Lưu / Gửi duyệt / Duyệt / Hoàn tác duyệt / Lịch sử */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 pb-2 border-b border-gray-100">
        <div className="flex flex-wrap items-center gap-2">
          {!isLockedForUser ? (
            <>
              <Button
                type="primary"
                size="small"
                icon={<CheckCircleOutlined />}
                style={{ backgroundColor: '#16a34a', borderColor: '#16a34a' }}
                onClick={onSelectAllMax}
                className="font-medium text-xs"
              >
                Tích chọn tất cả Đảm bảo (Tối đa 30đ)
              </Button>
              <Button
                size="small"
                icon={<ReloadOutlined />}
                onClick={onResetScores}
                className="text-xs"
              >
                Đặt lại điểm về 0
              </Button>
            </>
          ) : (
            <span className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1">
              Hồ sơ đã hoàn tất duyệt (Nếu cần đánh giá lại, vui lòng liên hệ Manager để Hoàn tác duyệt).
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="small"
            icon={<HistoryOutlined />}
            onClick={onOpenHistory}
            className="text-xs font-medium"
          >
            Lịch sử {historyCount > 0 ? `(${historyCount})` : ''}
          </Button>

          {!isLockedForUser && (
            <Button
              size="small"
              icon={<SaveOutlined />}
              loading={submitting}
              onClick={onSaveDraft}
              className="text-xs font-medium"
            >
              Lưu tạm
            </Button>
          )}

          {!isLockedForUser && (
            <Tooltip title="Lưu toàn bộ thông tin đã cập nhật và gửi lên Cấp trưởng / Manager duyệt">
              <Button
                type="primary"
                size="small"
                icon={<SendOutlined />}
                loading={submitting}
                onClick={onSubmitForApproval}
                className="text-xs font-semibold bg-blue-600 hover:bg-blue-500"
              >
                {status === 'SUBMITTED' ? 'Cập nhật & Gửi lại duyệt' : 'Gửi duyệt'}
              </Button>
            </Tooltip>
          )}

          {canApprove && !isLockedForUser && (
            <Tooltip title="Cập nhật lại các chỉnh sửa của quản lý và xác nhận duyệt mức chấm điểm / xếp loại">
              <Button
                type="primary"
                size="small"
                icon={<AuditOutlined />}
                loading={approving}
                onClick={onApprove}
                style={{ backgroundColor: '#059669', borderColor: '#059669' }}
                className="text-xs font-semibold"
              >
                {status === 'APPROVED' ? 'Cập nhật & Duyệt lại' : 'Duyệt'}
              </Button>
            </Tooltip>
          )}

          {isManagerOrAdmin && status === 'APPROVED' && (
            <Popconfirm
              title="Hoàn tác duyệt Phụ lục 1B?"
              description="Hồ sơ sẽ quay về trạng thái Chờ duyệt để Cấp trưởng có thể đánh giá và duyệt lại."
              okText="Hoàn tác duyệt"
              cancelText="Hủy"
              okButtonProps={{ danger: true, loading: undoing }}
              onConfirm={onUndoApprove}
            >
              <Button
                danger
                size="small"
                icon={<RollbackOutlined />}
                loading={undoing}
                className="text-xs font-semibold"
              >
                Hoàn tác duyệt
              </Button>
            </Popconfirm>
          )}
        </div>
      </div>

      {/* Hàng 3: Mức xếp loại chất lượng (trải rộng toàn hàng, dễ chọn) */}
      <div className="pt-1 text-xs sm:text-[13px]">
        <div className="font-semibold text-gray-700 mb-2">
          {canApprove
            ? 'Mức xếp loại chất lượng (Có thể điều chỉnh trước khi Duyệt):'
            : 'Mức tự đề xuất xếp loại chất lượng:'}
        </div>
        <Radio.Group
          value={canApprove ? (pl1bState?.approvedRank || activeRank) : activeRank}
          disabled={isLockedForUser}
          onChange={(e) => {
            const val = e.target.value;
            if (canApprove) {
              onChangeState({ ...pl1bState, selfRank: val, approvedRank: val, isManualRank: true });
            } else {
              onChangeState({ ...pl1bState, selfRank: val, isManualRank: true });
            }
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 w-full font-medium"
        >
          <Radio value="XS" className="bg-slate-50/80 border border-slate-200 rounded-lg px-3 py-1.5 m-0">
            <span className={(canApprove ? (pl1bState?.approvedRank || activeRank) : activeRank) === 'XS' ? 'text-green-700 font-bold' : ''}>
              1. Xuất sắc (≥ 90đ)
            </span>
          </Radio>
          <Radio value="T" className="bg-slate-50/80 border border-slate-200 rounded-lg px-3 py-1.5 m-0">
            <span className={(canApprove ? (pl1bState?.approvedRank || activeRank) : activeRank) === 'T' ? 'text-blue-700 font-bold' : ''}>
              2. Tốt (70đ - 89đ)
            </span>
          </Radio>
          <Radio value="HTNV" className="bg-slate-50/80 border border-slate-200 rounded-lg px-3 py-1.5 m-0">
            <span className={(canApprove ? (pl1bState?.approvedRank || activeRank) : activeRank) === 'HTNV' ? 'text-amber-700 font-bold' : ''}>
              3. Hoàn thành (50đ - 69đ)
            </span>
          </Radio>
          <Radio value="KHT" className="bg-slate-50/80 border border-slate-200 rounded-lg px-3 py-1.5 m-0">
            <span className={(canApprove ? (pl1bState?.approvedRank || activeRank) : activeRank) === 'KHT' ? 'text-red-600 font-bold' : ''}>
              4. Không hoàn thành (&lt; 50đ)
            </span>
          </Radio>
        </Radio.Group>
      </div>

      {/* Hàng 4: Thông tin cá nhân (Ngày sinh, Chức vụ Đảng, Chức vụ đoàn thể) - dàn đều toàn chiều ngang */}
      <div className="pt-2 border-t border-gray-100 text-xs sm:text-[13px]">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <div className="font-semibold text-gray-700 mb-1.5">Ngày sinh:</div>
            <Input
              size="middle"
              disabled={isLockedForUser}
              placeholder="DD/MM/YYYY"
              value={effectiveDob}
              onChange={(e) => onChangeState({ ...pl1bState, dob: e.target.value })}
              className="w-full text-sm rounded-lg"
            />
          </div>
          <div>
            <div className="font-semibold text-gray-700 mb-1.5">Chức vụ Đảng:</div>
            <Input
              size="middle"
              disabled={isLockedForUser}
              placeholder="VD: Đảng viên, Bí thư chi bộ..."
              value={effectiveParty}
              onChange={(e) => onChangeState({ ...pl1bState, partyRole: e.target.value })}
              className="w-full text-sm rounded-lg"
            />
          </div>
          <div>
            <div className="font-semibold text-gray-700 mb-1.5">Chức vụ đoàn thể:</div>
            <Input
              size="middle"
              disabled={isLockedForUser}
              placeholder="VD: Công đoàn viên, Ủy viên BCH..."
              value={effectiveUnion}
              onChange={(e) => onChangeState({ ...pl1bState, unionRole: e.target.value })}
              className="w-full text-sm rounded-lg"
            />
          </div>
        </div>
        {missingDbFields.length > 0 && (
          <div className="text-xs text-amber-700 mt-1.5 italic">
            * Hồ sơ thành viên chưa có: {missingDbFields.join(', ')}. Khi nhập và Lưu/Gửi duyệt sẽ tự động lưu vào Quản lý người dùng cho các lần sau.
          </div>
        )}
      </div>

      {/* Chọn Lãnh đạo Ban Giám hiệu nhận duyệt (Bắt buộc đối với tài khoản Cấp trưởng / Cấp phó khi gửi duyệt) */}
      {(requiresBghReviewer || pl1bState?.reviewer) && (
        <div className="pt-2 border-t border-gray-100 text-xs sm:text-[13px]">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
            <div className="font-semibold text-blue-900 whitespace-nowrap">
              Lãnh đạo Ban Giám hiệu nhận duyệt {requiresBghReviewer ? <span className="text-red-500">*</span> : ':'}
            </div>
            <div className="flex-1 max-w-xl">
              <Select
                size="middle"
                allowClear
                showSearch
                optionFilterProp="label"
                disabled={isLockedForUser || !requiresBghReviewer}
                placeholder="-- Chọn Lãnh đạo Ban Giám hiệu phù hợp để Gửi duyệt --"
                className="w-full"
                value={pl1bState?.reviewer?._id || pl1bState?.reviewer || undefined}
                onChange={(val) => {
                  const found = bghUsers.find((u) => String(u._id) === String(val));
                  onChangeState({
                    ...pl1bState,
                    reviewer: found
                      ? { _id: found._id, name: found.name, position: found.position }
                      : val || null,
                  });
                }}
                options={bghUsers.map((u) => ({
                  value: u._id,
                  label: `${u.name}${u.position?.positionName ? ` (${u.position.positionName})` : ''}`,
                }))}
              />
            </div>
          </div>
        </div>
      )}

      {/* Hàng 5: Ý kiến / Nhận xét của cấp có thẩm quyền (Manager / Cấp trưởng nhập khi duyệt, người dùng xem khi đã duyệt) */}
      {(canApprove || (status === 'APPROVED' && pl1bState?.authorityComment)) && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-2 border-t border-gray-100 text-xs sm:text-[13px]">
          <div className="md:col-span-9">
            <div className="font-semibold text-gray-700 mb-1.5">Nhận xét / Ghi chú của cấp có thẩm quyền:</div>
            <Input
              size="middle"
              disabled={!canApprove || isLockedForUser}
              placeholder="Nhập nhận xét hoặc lý do điều chỉnh xếp loại/điểm (nếu có)..."
              value={pl1bState?.authorityComment || ''}
              onChange={(e) => onChangeState({ ...pl1bState, authorityComment: e.target.value })}
              className="w-full text-sm rounded-lg"
            />
          </div>
          <div className="md:col-span-3">
            <div className="font-semibold text-gray-700 mb-1.5">Điểm chốt duyệt (thang 100):</div>
            <Input
              size="middle"
              type="number"
              min={0}
              max={100}
              step={0.1}
              disabled={!canApprove || isLockedForUser}
              placeholder={String(finalTotalScore)}
              value={
                pl1bState?.approvedScore !== undefined && pl1bState?.approvedScore !== null
                  ? pl1bState.approvedScore
                  : finalTotalScore
              }
              onChange={(e) => {
                const rawVal = e.target.value;
                onChangeState({
                  ...pl1bState,
                  approvedScore: rawVal === '' ? null : Number(rawVal),
                });
              }}
              className="w-full text-sm font-semibold text-emerald-700 rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function PhuLuc1BReport({
  record,
  periodLabel,
  pl1bState,
  onChangeState,
  onSelectAllMax,
  onResetScores,
  effectiveSignature,
  isPrintView = false,
  isLockedForUser = false,
}) {
  const user = record.user || {};
  const userName = user.name || '';
  const userPosition = user.position?.positionName || 'Chuyên viên';
  const deptName = user.department?.departmentName || '';
  const details = record.details || [];

  const scores = pl1bState?.scores || {};
  const notes = pl1bState?.notes || {};

  // Điểm KPI thang 70 tự động lấy từ Phụ lục 4
  const kpiScore70 = useMemo(() => {
    if (record.kpiScore70 !== undefined) return Number(record.kpiScore70);
    const base = record.kpiScore !== undefined ? record.kpiScore : 0;
    return Number(((base * 70) / 100).toFixed(1));
  }, [record.kpiScore70, record.kpiScore]);

  // Điểm thưởng
  const bonusScore = Number(record.totalBonusScore || 0);

  // Tính tổng điểm A
  const totalScoreA = useMemo(() => {
    let sum = 0;
    PL1B_SECTIONS.forEach((sec) => {
      sec.items.forEach((item) => {
        sum += Number(scores[item.code] !== undefined ? scores[item.code] : item.maxScore);
      });
    });
    return Math.min(PL1B_MAX_SCORE_A, Math.round(sum * 10) / 10);
  }, [scores]);

  // Tổng điểm A + B + Điểm thưởng
  const finalTotalScore = useMemo(() => {
    const raw = totalScoreA + kpiScore70 + bonusScore;
    return Number(Math.min(100, Math.round(raw * 10) / 10).toFixed(1));
  }, [totalScoreA, kpiScore70, bonusScore]);

  // Gợi ý mức xếp loại tự động theo tổng điểm
  const suggestedRank = useMemo(() => {
    return getRankByScore(finalTotalScore);
  }, [finalTotalScore]);

  const activeRank = resolveEffectiveRank(pl1bState, finalTotalScore);

  // Cập nhật điểm cho 1 tiêu chí -> tự động cập nhật lại mức xếp loại theo điểm mới
  const handleScoreChange = (code, maxScore, val) => {
    if (isLockedForUser) return;
    let numeric = Number(val);
    if (isNaN(numeric) || numeric < 0) numeric = 0;
    if (numeric > maxScore) numeric = maxScore;
    numeric = Math.round(numeric * 10) / 10;

    const newScores = { ...scores, [code]: numeric };
    let nextSumA = 0;
    PL1B_SECTIONS.forEach((sec) => {
      sec.items.forEach((item) => {
        nextSumA += Number(newScores[item.code] !== undefined ? newScores[item.code] : item.maxScore);
      });
    });
    const nextTotalA = Math.min(PL1B_MAX_SCORE_A, Math.round(nextSumA * 10) / 10);
    const nextFinal = Number(Math.min(100, Math.round((nextTotalA + kpiScore70 + bonusScore) * 10) / 10).toFixed(1));
    const nextAutoRank = getRankByScore(nextFinal);

    onChangeState({
      ...pl1bState,
      scores: newScores,
      selfRank: nextAutoRank,
      isManualRank: false,
      ...(pl1bState?.approvedRank ? { approvedRank: nextAutoRank } : {}),
    });
  };

  // Cập nhật ghi chú cho 1 tiêu chí
  const handleNoteChange = (code, noteText) => {
    if (isLockedForUser) return;
    const newNotes = { ...notes, [code]: noteText };
    onChangeState({ ...pl1bState, notes: newNotes });
  };

  // Lọc chỉ các công việc hoàn thành vượt tiến độ / vượt chỉ tiêu (không bao gồm công việc trễ/quá hạn)
  const earlyTasks = useMemo(() => {
    return details.filter((t) => {
      const deadlineRaw = t.subtaskInfo?.endDate || t.endDate || t.deadline;
      const compDateRaw = t.subtaskInfo?.completedAt || t.completedAt;
      if (t.isLate || t.isOverdue || (t.workingDaysLate && t.workingDaysLate > 0) || (t.daysLate && t.daysLate > 0) || (Boolean(compDateRaw) && t.isOnTime === false)) {
        return false;
      }
      if (compDateRaw && deadlineRaw) {
        const compDay = dayjs(compDateRaw).format('YYYY-MM-DD');
        const endDay = dayjs(deadlineRaw).format('YYYY-MM-DD');
        if (compDay > endDay) return false;
        if (compDay < endDay) return true;
      }
      if (t.isExceeded && compDateRaw) return true;
      if (t.isEarly && compDateRaw) return true;
      if (Number(t.bonusScore) > 0 && compDateRaw) return true;
      return false;
    });
  }, [details]);

  return (
    <div className="bg-white p-4 sm:p-6 text-black font-['Times_New_Roman',serif] text-[13px] leading-relaxed">
      {/* Góc trên phải: Mẫu 01-B */}
      <div className="text-right font-bold text-xs mb-2">Mẫu 01-B</div>

      {/* Header Quốc hiệu / Đơn vị */}
      <div className="flex justify-between items-start mb-4">
        <div className="text-center w-[45%]">
          <div className="text-xs uppercase">ỦY BAN NHÂN DÂN</div>
          <div className="text-xs uppercase">THÀNH PHỐ HỒ CHÍ MINH</div>
          <div className="text-xs font-bold uppercase">TRƯỜNG CAO ĐẲNG BÁCH KHOA</div>
          <div className="text-xs font-bold uppercase underline">NAM SÀI GÒN</div>
        </div>
        <div className="text-center w-[52%]">
          <div className="text-xs font-bold uppercase">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
          <div className="text-xs font-bold underline">Độc lập - Tự do - Hạnh phúc</div>
          <div className="italic text-xs mt-1">
            Thành phố Hồ Chí Minh, ngày {new Date().getDate()} tháng {new Date().getMonth() + 1} năm {new Date().getFullYear()}
          </div>
        </div>
      </div>

      {/* Tiêu đề BẢN TỰ ĐÁNH GIÁ, XẾP LOẠI CỦA CÁ NHÂN */}
      <div className="text-center my-4">
        <h2 className="text-base sm:text-lg font-bold uppercase tracking-wide !mb-1">
          BẢN TỰ ĐÁNH GIÁ, XẾP LOẠI CỦA CÁ NHÂN
        </h2>
        <div className="font-bold text-sm uppercase">{periodLabel}</div>
      </div>

      {/* Thông tin cá nhân (chia 2 cột thẳng hàng cho giao diện, In & PDF) */}
      <div className="mb-4 text-xs sm:text-sm">
        <table className="pl1b-info-table w-full border-collapse">
          <tbody>
            <tr>
              <td className="w-1/2 pr-4 py-0.5 align-top">
                Họ và tên: <strong className="uppercase">{userName}</strong>
              </td>
              <td className="w-1/2 pl-2 py-0.5 align-top">
                Ngày sinh: <strong>{pl1bState?.dob || user.birthDate || '....................'}</strong>
              </td>
            </tr>
            <tr>
              <td className="w-1/2 pr-4 py-0.5 align-top">
                Chức vụ Đảng: <strong>{pl1bState?.partyRole || user.partyPosition || '....................'}</strong>
              </td>
              <td className="w-1/2 pl-2 py-0.5 align-top">
                Chức vụ chính quyền: <strong>{userPosition || '....................'}</strong>
              </td>
            </tr>
            <tr>
              <td className="w-1/2 pr-4 py-0.5 align-top">
                Chức vụ đoàn thể: <strong>{pl1bState?.unionRole || user.unionPosition || '....................'}</strong>
              </td>
              <td className="w-1/2 pl-2 py-0.5 align-top">
                Đơn vị công tác: <strong>{deptName || 'Trường Cao đẳng Bách khoa Nam Sài Gòn'}</strong>
              </td>
            </tr>
          </tbody>
        </table>

        <div className="pt-2.5">
          <div className="font-bold">I. Tự đánh giá kết quả thực hiện nhiệm vụ</div>
          <div className="italic text-xs text-gray-700">
            (Căn cứ vào nhiệm vụ được giao, cá nhân tự đánh giá kết quả thực hiện nhiệm vụ theo quý, như sau:)
          </div>
        </div>
      </div>

      {/* A. NHÓM TIÊU CHÍ CHUNG (30 ĐIỂM) */}
      <div className="mb-4">
        <div className="font-bold text-xs uppercase mb-1">A. NHÓM TIÊU CHÍ CHUNG (30 ĐIỂM)</div>
        <div className="overflow-x-auto w-full print:overflow-visible">
          <table className="w-full border-collapse border border-black text-xs table-fixed">
          <thead>
            <tr className="text-center font-bold bg-gray-100">
              <th className="border border-black p-1.5 w-[6%]">TT</th>
              <th className="border border-black p-1.5 w-[38%]">Tiêu chí / Nội dung</th>
              <th className="border border-black p-1.5 w-[10%]">
                Đảm bảo<br /><span className="font-normal text-[10px]">(Đánh dấu x)</span>
              </th>
              <th className="border border-black p-1.5 w-[11%]">
                Không đảm bảo<br /><span className="font-normal text-[10px]">(Đánh dấu x)</span>
              </th>
              <th className="border border-black p-1.5 w-[9%]">Điểm<br />tối đa</th>
              <th className="border border-black p-1.5 w-[14%]">
                Điểm đạt<br />
                <span className="font-normal text-[10px]">(Tối đa nếu đảm bảo; 0 nếu không đảm bảo)</span>
              </th>
              <th className="border border-black p-1.5 w-[12%]">Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {PL1B_SECTIONS.map((section) => {
              let secScore = 0;
              section.items.forEach((it) => {
                secScore += Number(scores[it.code] !== undefined ? scores[it.code] : it.maxScore);
              });
              secScore = Math.min(section.maxScore, Math.round(secScore * 10) / 10);

              return (
                <React.Fragment key={section.id}>
                  {/* Hàng tiêu đề nhóm (1. Về phẩm chất...) */}
                  <tr className="bg-slate-50 font-bold">
                    <td className="border border-black p-1.5 text-center">{section.id}</td>
                    <td className="border border-black p-1.5 text-left">{section.title}</td>
                    <td className="border border-black p-1.5 text-center"></td>
                    <td className="border border-black p-1.5 text-center"></td>
                    <td className="border border-black p-1.5 text-center font-bold">{section.maxScore}</td>
                    <td className="border border-black p-1.5 text-center font-bold text-blue-900">{secScore}</td>
                    <td className="border border-black p-1.5 text-center"></td>
                  </tr>

                  {/* Các tiêu chí con */}
                  {section.items.map((item) => {
                    const currentVal = Number(scores[item.code] !== undefined ? scores[item.code] : item.maxScore);
                    const isPass = currentVal === item.maxScore;
                    const isFail = currentVal === 0;

                    return (
                      <tr key={item.code} className="hover:bg-amber-50/40">
                        <td className="border border-black p-1.5 text-center font-medium">{item.code}</td>
                        <td className="border border-black p-1.5 text-left leading-normal">{item.content}</td>

                        {/* Cột Đảm bảo */}
                        <td
                          className={`border border-black p-1 text-center cursor-pointer select-none ${isPass ? 'bg-green-50 font-bold text-green-700' : ''}`}
                          onClick={() => handleScoreChange(item.code, item.maxScore, item.maxScore)}
                          title="Bấm để đánh dấu Đảm bảo (Chấm điểm tối đa)"
                        >
                          {isPass ? 'x' : ''}
                        </td>

                        {/* Cột Không đảm bảo */}
                        <td
                          className={`border border-black p-1 text-center cursor-pointer select-none ${isFail ? 'bg-red-50 font-bold text-red-600' : ''}`}
                          onClick={() => handleScoreChange(item.code, item.maxScore, 0)}
                          title="Bấm để đánh dấu Không đảm bảo (Chấm 0 điểm)"
                        >
                          {isFail ? 'x' : ''}
                        </td>

                        {/* Điểm tối đa */}
                        <td className="border border-black p-1.5 text-center font-medium">{item.maxScore}</td>

                        {/* Điểm đạt (Cho phép tự nhập nhưng không vượt quá điểm tối đa) */}
                        <td className="border border-black p-1 text-center font-bold">
                          <input
                            type="text"
                            inputMode="decimal"
                            readOnly={isLockedForUser}
                            className="screen-only w-full text-center font-bold bg-transparent border-0 outline-none p-0 m-0 text-xs text-black shadow-none ring-0 focus:ring-0"
                            value={currentVal}
                            onChange={(e) => {
                              if (isLockedForUser) return;
                              const val = parseFloat(e.target.value);
                              if (!isNaN(val)) {
                                handleScoreChange(item.code, item.maxScore, Math.min(item.maxScore, Math.max(0, val)));
                              } else if (e.target.value === '') {
                                handleScoreChange(item.code, item.maxScore, 0);
                              }
                            }}
                          />
                          <span className="hidden print-only">{currentVal}</span>
                        </td>

                        {/* Ghi chú */}
                        <td className="border border-black p-1 break-words">
                          <input
                            type="text"
                            readOnly={isLockedForUser}
                            className="screen-only w-full bg-transparent border-0 outline-none p-0 m-0 text-xs text-black shadow-none ring-0 focus:ring-0"
                            value={notes[item.code] || ''}
                            onChange={(e) => handleNoteChange(item.code, e.target.value)}
                            placeholder=""
                          />
                          <span className="hidden print-only">{notes[item.code] || ''}</span>
                        </td>
                      </tr>
                    );
                  })}
                </React.Fragment>
              );
            })}

            {/* Dòng Tổng (A) */}
            <tr className="bg-emerald-50 font-bold text-xs">
              <td className="border border-black p-1.5 text-center"></td>
              <td className="border border-black p-1.5 text-center uppercase">Tổng (A)</td>
              <td className="border border-black p-1.5 text-center"></td>
              <td className="border border-black p-1.5 text-center"></td>
              <td className="border border-black p-1.5 text-center text-sm">{PL1B_MAX_SCORE_A}</td>
              <td className="border border-black p-1.5 text-center text-sm font-extrabold text-emerald-800">
                {totalScoreA}
              </td>
              <td className="border border-black p-1.5 text-center font-normal italic">
                {totalScoreA === PL1B_MAX_SCORE_A ? 'Đạt tối đa 30/30đ' : ''}
              </td>
            </tr>

            {/* B. KẾT QUẢ THỰC HIỆN NHIỆM VỤ ĐƯỢC GIAO (70 ĐIỂM) */}
            <tr className="font-bold text-xs">
              <td className="border border-black p-1.5 text-center font-bold">B</td>
              <td colSpan={6} className="border border-black p-1.5 text-left font-bold uppercase">
                KẾT QUẢ THỰC HIỆN NHIỆM VỤ ĐƯỢC GIAO (70 ĐIỂM)
              </td>
            </tr>

            {/* Hàng nội dung: Chỉ ghi như hình và liệt kê các công việc vượt tiến độ */}
            <tr>
              <td colSpan={4} className="border border-black p-2 align-top text-left text-xs min-h-[50px]">
                <div className="text-red-600 italic">
                  Nhập những nhiệm vụ trọng tâm được giao trong quý đã thực hiện
                </div>
                {earlyTasks.length > 0 && (
                  <div className="mt-2 space-y-1">
                    <div className="font-bold text-blue-900 not-italic text-xs">
                      * Các nhiệm vụ hoàn thành vượt tiến độ ({earlyTasks.length} nhiệm vụ):
                    </div>
                    {earlyTasks.map((t, idx) => (
                      <div key={t._id || idx} className="text-xs text-gray-800 pl-2">
                        - <strong>{t.title}</strong>: {t.outputResult || 'Hoàn thành vượt tiến độ'}
                        {t.subtaskInfo?.completedAt || t.completedAt ? ` (Hoàn thành: ${new Date(t.subtaskInfo?.completedAt || t.completedAt).toLocaleDateString('vi-VN')})` : ''}
                      </div>
                    ))}
                  </div>
                )}
              </td>
              <td className="border border-black p-1.5 text-center align-middle font-bold text-xs leading-tight">
                Điểm tối đa<br />(70 điểm)
              </td>
              <td className="border border-black p-1.5 text-center align-middle font-bold text-xs leading-tight">
                Điểm đạt được<br />= Điểm KPI đã tính tại bảng tính điểm
              </td>
              <td className="border border-black p-1.5 text-center align-middle font-bold text-xs">
                Ghi chú
              </td>
            </tr>

            {/* Dòng TỔNG (B) = Điểm KPI đã tính tại bảng tính điểm */}
            <tr className="font-bold text-xs">
              <td colSpan={4} className="border border-black p-1.5 text-right font-bold uppercase">
                TỔNG (B) = Điểm KPI đã tính tại bảng tính điểm
              </td>
              <td className="border border-black p-1.5 text-center text-sm font-bold">70</td>
              <td className="border border-black p-1.5 text-center text-sm font-extrabold text-blue-900">
                {kpiScore70}
              </td>
              <td className="border border-black p-1.5 text-center"></td>
            </tr>

            {/* C. ĐIỂM THƯỞNG (Nếu có) */}
            <tr className="font-bold text-xs">
              <td className="border border-black p-1.5 text-center font-bold">C</td>
              <td colSpan={3} className="border border-black p-1.5 text-left font-bold uppercase">
                ĐIỂM THƯỞNG (Nếu có)
              </td>
              <td className="border border-black p-1.5 text-center"></td>
              <td className="border border-black p-1.5 text-center text-sm font-extrabold text-amber-700">
                {bonusScore > 0 ? `+${bonusScore}` : ''}
              </td>
              <td className="border border-black p-1.5 text-center"></td>
            </tr>

            {/* TỔNG (A+B + Điểm thưởng (nếu có)) = */}
            <tr className="font-bold text-xs bg-yellow-50/50">
              <td colSpan={4} className="border border-black p-1.5 text-right font-bold text-sm uppercase">
                TỔNG (A+B + Điểm thưởng (nếu có)) =
              </td>
              <td className="border border-black p-1.5 text-center text-base font-extrabold">100</td>
              <td className="border border-black p-1.5 text-center text-base font-black text-red-600">
                {finalTotalScore}
              </td>
              <td className="border border-black p-1.5 text-center"></td>
            </tr>
          </tbody>
        </table>
        </div>
      </div>

      {/* II. Tự đề xuất xếp loại mức chất lượng */}
      <div className="mt-4 mb-2 space-y-1.5">
        <div className="flex items-baseline gap-1.5 w-full overflow-hidden">
          <span className="font-bold text-xs sm:text-sm whitespace-nowrap">
            II. Tự đề xuất xếp loại mức chất lượng:
          </span>
          <span className="font-bold text-black uppercase underline whitespace-nowrap text-xs sm:text-sm">
            {activeRank === 'XS'
              ? 'Hoàn thành xuất sắc nhiệm vụ'
              : activeRank === 'T'
              ? 'Hoàn thành tốt nhiệm vụ'
              : activeRank === 'HTNV'
              ? 'Hoàn thành nhiệm vụ'
              : 'Không hoàn thành nhiệm vụ'}
          </span>
          <span className="flex-1 border-b border-dotted border-gray-500 mb-0.5 min-w-[20px]"></span>
        </div>

        <div className="italic text-[11px] sm:text-xs text-gray-700">
          (Theo 04 mức: - Hoàn thành xuất sắc nhiệm vụ, 2- Hoàn thành tốt nhiệm vụ, 3- Hoàn thành nhiệm vụ và 4- Không hoàn thành nhiệm vụ)
        </div>

        <div className="text-[11px] sm:text-xs italic text-gray-700 leading-relaxed text-justify mt-2">
          Tiêu chí đánh giá, xếp loại chất lượng thực hiện theo mục 2.3, khoản 2, phần IV của Kế hoạch số 13-KH/TU của Ban Thường vụ Thành ủy; trong đó, trường hợp cá nhân “Hoàn thành xuất sắc nhiệm vụ” ngoài kết quả tổng điểm đạt từ 90 điểm trở lên, các địa phương, lĩnh vực, cơ quan, đơn vị, bộ phận do cá nhân trực tiếp lãnh đạo, quản lý hoàn thành 100% nhiệm vụ được giao; trong đó có ít nhất 30% số nhiệm vụ hoàn thành vượt mức yêu cầu.
        </div>
      </div>

      {/* CÁ NHÂN TỰ ĐÁNH GIÁ (Nằm phía bên phải dưới Mục II như hình mẫu) */}
      <div className="grid grid-cols-12 mt-4 mb-4">
        <div className="col-span-5 sm:col-span-6"></div>
        <div className="col-span-7 sm:col-span-6 text-center">
          <div className="font-bold text-xs sm:text-sm uppercase tracking-wide">
            CÁ NHÂN TỰ ĐÁNH GIÁ
          </div>
          <div className="italic text-[11px] sm:text-xs text-gray-600 mb-1">
            (Ký, ghi rõ họ tên)
          </div>

          {effectiveSignature?.fileId ? (
            <div className="h-20 flex items-center justify-center py-1">
              <img
                src={`${API_URL}/api/signature/image/${effectiveSignature.fileId}`}
                alt="Chữ ký"
                className="max-h-16 max-w-[160px] object-contain mix-blend-multiply pointer-events-none"
                crossOrigin="anonymous"
                onError={(e) => {
                  e.target.style.display = 'none';
                }}
              />
            </div>
          ) : (
            <div className="h-20"></div>
          )}

          <div className="font-bold text-xs sm:text-sm uppercase text-gray-900 mt-1">{userName}</div>
        </div>
      </div>

      {/* III. Nhận xét, đánh giá của cấp có thẩm quyền (Toàn bộ chiều rộng bên dưới chữ ký cá nhân) */}
      <div className="mt-4 pt-3 border-t border-gray-300">
        <div className="font-bold text-xs sm:text-sm uppercase mb-2">
          III. Nhận xét, đánh giá của cấp có thẩm quyền
        </div>
        <div className="text-xs sm:text-sm space-y-2 mb-4 leading-loose text-gray-800">
          {pl1bState?.status === 'APPROVED' ? (
            <>
              <div className="flex items-start flex-wrap gap-1">
                <span className="whitespace-nowrap">- Chấm điểm:&nbsp;</span>
                <strong className="text-gray-900">
                  {pl1bState?.approvedScore ?? finalTotalScore} / 100 điểm
                </strong>
                {pl1bState?.authorityComment && (
                  <span className="text-gray-800 italic ml-2">
                    ({pl1bState.authorityComment})
                  </span>
                )}
              </div>
              <div className="flex items-start flex-wrap gap-1">
                <span className="whitespace-nowrap">- Đề xuất xếp loại:&nbsp;</span>
                <strong className="text-gray-900">
                  {PL1B_RANK_LABELS[pl1bState?.approvedRank || activeRank] || activeRank}
                </strong>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center">
                <span className="whitespace-nowrap">- Chấm điểm:&nbsp;</span>
                <span className="border-b border-dotted border-gray-400 flex-1 h-4"></span>
              </div>
              <div className="flex items-center">
                <span className="whitespace-nowrap">- Đề xuất xếp loại:&nbsp;</span>
                <span className="border-b border-dotted border-gray-400 flex-1 h-4"></span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* XÁC NHẬN CỦA TẬP THỂ LÃNH ĐẠO CƠ QUAN, ĐƠN VỊ (Nằm phía bên phải dưới Mục III) */}
      <div className="grid grid-cols-12 mt-2">
        <div className="col-span-5 sm:col-span-6"></div>
        <div className="col-span-7 sm:col-span-6 text-center">
          <div className="font-bold text-xs sm:text-sm uppercase leading-tight">
            XÁC NHẬN CỦA<br />
            TẬP THỂ LÃNH ĐẠO CƠ QUAN, ĐƠN VỊ
          </div>
          <div className="italic text-[11px] sm:text-xs text-gray-600 mt-0.5">
            *(Xác lập thời điểm, ký, ghi rõ họ tên và đóng dấu)*
          </div>
          {pl1bState?.status === 'APPROVED' ? (
            <div className="py-6 text-xs text-emerald-800 font-semibold">
              <div>Đã duyệt: {pl1bState?.approvedBy?.name || 'Cấp có thẩm quyền'}</div>
              {pl1bState?.approvedAt && (
                <div className="italic font-normal text-gray-600">
                  ({dayjs(pl1bState.approvedAt).format('DD/MM/YYYY HH:mm')})
                </div>
              )}
            </div>
          ) : (
            <div className="h-28"></div>
          )}
        </div>
      </div>
    </div>
  );
}
