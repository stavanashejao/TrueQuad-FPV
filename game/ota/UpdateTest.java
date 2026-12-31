package games.apexfpv.valleys;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.zip.GZIPOutputStream;

public final class UpdateTest {
    static File root;
    static byte[] bytes(String file)throws Exception{return Files.readAllBytes(new File(root,file).toPath());}
    static Updates launch()throws Exception{
        return new Updates(root,name->new FileInputStream(new File(root,"base/"+name)));
    }
    interface Task { void run()throws Exception; }
    static void reject(Task t)throws Exception{
        try{ t.run(); }catch(Exception expected){return;}
        throw new AssertionError("Accepted invalid operation");
    }
    static void expect(boolean ok){if(!ok)throw new AssertionError();}
    static InputStream fetch(String name)throws IOException{
        return new FileInputStream(new File(root,"feed/"+name));
    }
    static boolean same(Updates store,String source,String file)throws Exception{
        return Arrays.equals(bytes(source+"/"+file),Updates.read(store.open(file),8000000));
    }
    public static void main(String[] args)throws Exception{
        root=new File(args[0]);
        if(new File(root,"gamebase").exists()){
            File game=new File(root,"live-test");
            Updates.Source assets=name->new FileInputStream(new File(name.endsWith(".idx")||name.endsWith(".der")?new File(root,"assets"):new File("dist"),name));
            Updates live=new Updates(game,assets);
            expect(live.check(bytes("delta/6.idx"))>0);
            live.stage(name->new FileInputStream(new File(root,"delta/"+name)),(n,m)->{});
            Updates upgraded=new Updates(game,assets);
            expect(upgraded.version()==1&&same(upgraded,"copy","index.html"));
            expect(same(upgraded,"copy","icon512.png"));
            upgraded.confirm();
        }
        Updates base=launch();
        expect(base.version()==0&&same(base,"base","index.html"));
        byte[] one=bytes("one"),two=bytes("feed/6.idx"),tampered=one.clone();
        tampered[tampered.length-4]^=1;
        reject(()->base.check(tampered));
        reject(()->base.check(bytes("feed/7.idx")));
        reject(()->base.open("../update.der"));
        long delta=base.check(one);
        expect(delta>0&&delta<70000);
        ByteArrayOutputStream bad=new ByteArrayOutputStream();
        try(GZIPOutputStream z=new GZIPOutputStream(bad)){z.write(42);}
        reject(()->base.stage(name->new ByteArrayInputStream(bad.toByteArray()),(n,m)->{}));
        expect(launch().version()==0);
        List<String> downloaded=new ArrayList<>();
        reject(()->base.stage(name->{
            if(!downloaded.isEmpty())throw new IOException("Interrupted");
            downloaded.add(name);
            return fetch(name);
        },(n,m)->{}));
        Updates resume=launch();
        long remaining=resume.check(one);
        expect(remaining>0&&remaining<delta);
        resume.prepare(name->{
            expect(!downloaded.contains(name));downloaded.add(name);
            return fetch(name);
        },(n,m)->expect(n<=m&&m==remaining));
        expect(same(resume,"base","index.html")&&downloaded.size()==2);
        Updates offline=launch();
        expect(offline.version()==0&&offline.readyToInstall()&&offline.candidateVersion()==1);
        expect(same(offline,"base","index.html"));
        offline.activate();
        Updates trial=launch();
        expect(!trial.readyToInstall());
        expect(same(trial,"base","unchanged.txt"));
        expect(trial.version()==1&&same(trial,"next","game-v2.js"));
        reject(()->trial.open("game.js"));
        Updates rollback=launch();
        expect(rollback.version()==0);
        rollback.check(one);
        rollback.stage(UpdateTest::fetch,(n,m)->{});
        Updates verified=launch();
        verified.confirm();
        Updates current=launch();
        expect(current.version()==1&&current.check(one)==-1);
        expect(current.check(two)==0);
        current.stage(name->{throw new AssertionError("Fetched unchanged content");},(n,m)->{});
        expect(launch().version()==2);
        Updates previous=launch();
        expect(previous.version()==1);
        reject(()->previous.check(one));
        previous.restore();
        expect(launch().version()==0);
        System.out.println("OTA passed. Changed bytes "+delta+" in two blocks for a renamed 2 MiB asset with an insertion and a changed index. Resume, rollback, integrity, compatibility, restore and replay checks passed.");
    }
}
