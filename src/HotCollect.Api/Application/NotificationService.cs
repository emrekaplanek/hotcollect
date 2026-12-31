using HotCollect.Infrastructure;
using HotCollect.Domain;
namespace HotCollect.Application;
public sealed class NotificationService(Database database)
{
    public async Task<object> Read(string user,int page,CancellationToken ct)
    {
        if(page<1||page>100000)throw new AppError(400,"Geçersiz sayfa.");await using var db=await database.Open(ct);
        var rows=await Database.Query(db,"SELECT n.id,n.kind,n.message,n.created_at,n.read_at,CASE WHEN n.kind LIKE 'moderation:%' OR n.kind='appeal' THEN coalesce('/u/'||(SELECT og.username FROM hotcollect.garages og WHERE og.user_id=@u),'#community') WHEN n.kind LIKE 'account.%' THEN '#profile' WHEN n.garage_user IS NOT NULL THEN '/garaj/'||g.slug WHEN n.content_id IS NOT NULL THEN '#community?tab=topics&topic='||coalesce(c.parent_id,c.id)::text ELSE '#community' END AS destination FROM hotcollect.community_notices n LEFT JOIN hotcollect.community_content c ON c.id=n.content_id LEFT JOIN hotcollect.garages g ON g.user_id=n.garage_user LEFT JOIN hotcollect.users gu ON gu.id=g.user_id LEFT JOIN hotcollect.public_lists pl ON pl.list_id=n.list_id WHERE n.user_id=@u AND (n.garage_user IS NULL OR (g.public AND gu.account_status='Active')) AND (n.list_id IS NULL OR pl.public) AND (n.content_id IS NULL OR (n.kind LIKE 'moderation:%' AND c.author=@u) OR (c.status='Published' AND NOT c.hidden AND EXISTS(SELECT 1 FROM hotcollect.users cu WHERE cu.id=c.author AND cu.account_status='Active') AND (c.parent_id IS NULL OR EXISTS(SELECT 1 FROM hotcollect.community_content parent WHERE parent.id=c.parent_id AND parent.status='Published' AND NOT parent.hidden)) AND (c.garage_user IS NULL OR EXISTS(SELECT 1 FROM hotcollect.garages cg JOIN hotcollect.users owner ON owner.id=cg.user_id WHERE cg.user_id=c.garage_user AND cg.public AND cg.comments_enabled AND owner.account_status='Active')) AND NOT EXISTS(SELECT 1 FROM hotcollect.community_blocks b WHERE (b.actor=@u AND b.target=c.author) OR(b.target=@u AND b.actor=c.author)))) ORDER BY n.created_at DESC,n.id DESC LIMIT 25 OFFSET @offset",ct,("u",user),("offset",(page-1)*24));
        await LocaleService.TranslateMessages(db,rows,ct);
        return new{items=rows.Take(24),hasMore=rows.Count>24,page};
    }
}
