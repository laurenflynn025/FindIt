import {users, reports, claims, conversations} from '../config/mongoCollections.js';

const toList = (groups) =>
    groups
        .map((g) => ({label: g._id ?? 'Unknown', count: g.count}))
        .sort((a, b) => b.count - a.count);

const formatDate = (date) => {
    if(!date) {
        return '';
    }
    const d = new Date(date);
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${month}/${day}/${d.getFullYear()}`;
};

export const getAdminStats = async () => {
    const userCol = await users();
    const reportCol = await reports();
    const claimCol = await claims();
    const conversationCol = await conversations();
    
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);

    const[
        totalUsers,
        totalReports,
        reportsThisWeek,
        totalClaims,
        totalConversations,
        reportsByStatus,
        reportsByType,
        reportsByCategory,
        claimsByStatus
    ] = await Promise.all([
        userCol.countDocuments({}),
        reportCol.countDocuments({}),
        reportCol.countDocuments({createdAt: {$gte: weekAgo}}),
        claimCol.countDocuments({}),
        conversationCol.countDocuments({}),
        reportCol.aggregate([{$group: {_id: '$status', count: {$sum: 1}}}]).toArray(),
        reportCol.aggregate([{$group: {_id: '$type', count: {$sum: 1}}}]).toArray(), 
        reportCol
            .aggregate([
                {$group: {_id: '$category', count: {$sum: 1}}},
                {$sort: {count: -1}}, 
                {$limit: 5}
            ]).toArray(),
        claimCol.aggregate([{$group: {_id: '$status', count: {$sum: 1}}}]).toArray()
  ]);

  const returned = reportsByStatus.find((g) => g._id === 'Returned');

  return {
    totalUsers,
    totalReports,
    reportsThisWeek,
    totalClaims,
    totalConversations,
    returnedCount: returned ? returned.count : 0,
    reportsByStatus: toList(reportsByStatus),
    reportsByType: toList(reportsByType),
    topCategories: toList(reportsByCategory),
    claimsByStatus: toList(claimsByStatus)
  };
};

// Every report, newest first, with the username of whoever posted it.
// Uses $lookup to join each report to its user.
export const getAllReportsForAdmin = async () => {
  const reportCol = await reports();
  const list = await reportCol
    .aggregate([
      {$sort: {createdAt: -1}},
      {
        $lookup: {
          from: 'users',
          localField: 'userId',
          foreignField: '_id',
          as: 'owner'
        }
      },
      {
        $project: {
          title: 1,
          type: 1,
          status: 1,
          category: 1,
          createdAt: 1,
          ownerUsername: {$ifNull: [{$arrayElemAt: ['$owner.username', 0]}, 'deleted user']}
        }
      }
    ])
    .toArray();

  return list.map((r) => ({
    _id: r._id.toString(),
    title: r.title,
    type: r.type,
    status: r.status,
    category: r.category,
    ownerUsername: r.ownerUsername,
    postedDate: formatDate(r.createdAt)
  }));
};