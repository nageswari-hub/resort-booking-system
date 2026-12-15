export function getAdminResortStatusSummary(resorts = []) {
  return resorts.reduce((summary, resort) => {
    summary.total += 1;
    if (resort?.status === 'active') summary.active += 1;
    else summary.inactive += 1;
    return summary;
  }, { total: 0, active: 0, inactive: 0 });
}
