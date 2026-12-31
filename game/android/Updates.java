package games.apexfpv.valleys;

import java.io.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.spec.X509EncodedKeySpec;
import java.util.*;
import java.util.zip.GZIPInputStream;

// No Android dependencies. Only signed web content can enter the private game store.
// A running WebView keeps one immutable snapshot for its entire lifetime.
final class Updates {
    interface Source { InputStream open(String name) throws IOException; }
    interface Progress { void report(long complete, long total); }
    static final int INDEX_LIMIT = 1024 * 1024;
    static final class Entry {
        final String path, digest;
        final List<Block> blocks = new ArrayList<>();
        Entry(String p, String d) { path=p; digest=d; }
    }
    static final class Block {
        final Entry file;
        final int offset, size;
        final String hash;
        Block(Entry f, int o, int s, String h) { file=f; offset=o; size=s; hash=h; }
    }
    static final class Snapshot {
        final Map<String,Entry> files=new HashMap<>();
        final Map<String,Block> chunks=new HashMap<>();
        final long sequence;
        final int build;
        final byte[] signed;
        Snapshot(byte[] bytes, PublicKey key, Snapshot bundled) throws Exception {
            signed=bytes;
            require(bytes.length<=INDEX_LIMIT);
            String content=new String(bytes,StandardCharsets.US_ASCII);
            if(key!=null){
                int split=content.indexOf('\n');
                require(split>0 && split<2048);
                Signature v=Signature.getInstance("SHA256withRSA");
                v.initVerify(key);
                v.update(bytes,split+1,bytes.length-split-1);
                require(v.verify(Base64.getDecoder().decode(content.substring(0,split))));
                content=content.substring(split+1);
            }
            String[] rows=content.split("\n");
            String[] header=rows[0].split(" ");
            require(header.length==(key==null?3:4) && header[0].equals("apex-v1"));
            if(key!=null)require(header[3].equals(hex(MessageDigest.getInstance("SHA-256").digest(bundled.signed))));
            build=Integer.parseInt(header[1]);
            sequence=Long.parseLong(header[2]);
            require(build>0 && (key==null?sequence==0:sequence>0));
            long total=0;
            for(int i=1;i<rows.length;i++){
                if(rows[i].startsWith("=")){
                    require(bundled!=null);
                    Entry e=bundled.files.get(rows[i].substring(1));
                    require(e!=null&&files.put(e.path,e)==null);
                    for(Block b:e.blocks){chunks.put(b.hash,b);total+=b.size;}
                    require(total<=192L*1024*1024);
                    continue;
                }
                String[] row=rows[i].split(" ");
                require(row.length==3 && row[0].length()<256 && !row[0].contains("..") &&
                    row[0].matches("([A-Za-z0-9_-]+/)*[A-Za-z0-9_.-]+\\.(html|js|wasm|mjs|css|webmanifest|svg|png|jpg|ogg|woff2|bin|txt)") &&
                    row[1].matches("[0-9a-f]{64}"));
                Entry entry=new Entry(row[0],row[1]);
                require(files.put(row[0],entry)==null);
                int at=0;
                for(String segment:row[2].split(",")){
                    String[] pair=segment.split(":");
                    require(pair.length==2 && pair[1].matches("[0-9a-f]{64}"));
                    int size=Integer.parseInt(pair[0]);
                    require(size>0 && size<=65536);
                    Block block=new Block(entry,at,size,pair[1]);
                    entry.blocks.add(block);
                    chunks.put(block.hash,block);
                    at+=size; total+=size;
                    require(total<=192L*1024*1024);
                }
            }
            require(files.containsKey("index.html"));
        }
    }
    private final Source assets;
    private final File root;
    private final PublicKey signer;
    private final Snapshot base;
    private final Snapshot active;
    private volatile Snapshot candidate, prepared;
    private boolean trial;
    private long highest;
    static void require(boolean ok) throws IOException {
        if(!ok)throw new IOException("Update verification failed");
    }
    static byte[] read(InputStream source,int limit)throws IOException {
        try(InputStream in=source;ByteArrayOutputStream buf=new ByteArrayOutputStream()){
            byte[] b=new byte[8192]; int n;
            while((n=in.read(b))!=-1){
                require(buf.size()+n<=limit);
                buf.write(b,0,n);
            }
            return buf.toByteArray();
        }
    }
    static String hex(byte[] digest){
        StringBuilder out=new StringBuilder();
        for(byte b:digest)out.append(Character.forDigit((b>>4)&15,16)).append(Character.forDigit(b&15,16));
        return out.toString();
    }
    private File local(String name){return new File(root,name);}
    private static void write(File dest,byte[] data)throws IOException{
        File temp=File.createTempFile("ota",".part",dest.getParentFile());
        try{
            try(FileOutputStream out=new FileOutputStream(temp)){
                out.write(data);out.getFD().sync();
            }
            Files.move(temp.toPath(),dest.toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
        }finally{temp.delete();}
    }
    private boolean bundled(Entry e){
        Entry original=base.files.get(e.path);
        return original!=null && original.digest.equals(e.digest);
    }
    private InputStream stream(Entry e)throws IOException {
        return bundled(e)?assets.open(e.path):new FileInputStream(local(e.digest));
    }
    private Snapshot load(String name){
        try{
            Snapshot s=new Snapshot(read(new FileInputStream(local(name)),INDEX_LIMIT),signer,base);
            require(s.build==base.build);
            for(Entry e:s.files.values()){
                if(bundled(e))continue;
                MessageDigest md=MessageDigest.getInstance("SHA-256");
                try(InputStream in=stream(e)){
                    byte[] b=new byte[8192];int n;
                    while((n=in.read(b))!=-1)md.update(b,0,n);
                }
                require(e.digest.equals(hex(md.digest())));
            }
            return s;
        }catch(Exception ignored){return null;}
    }
    Updates(File data,Source bundledAssets)throws Exception{
        assets=bundledAssets;
        base=new Snapshot(read(assets.open("baseline.idx"),INDEX_LIMIT),null,null);
        signer=KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(read(assets.open("update.der"),4096)));
        root=new File(data,"content-"+base.build);
        require(root.isDirectory()||root.mkdirs());
        // A pending package gets exactly one unconfirmed launch. A killed
        // or broken launch leaves the last confirmed snapshot intact.
        Snapshot good=load("good"), next=load("pending");
        if(local("highest").exists())highest=Long.parseLong(new String(read(new FileInputStream(local("highest")),32),StandardCharsets.US_ASCII));
        if(good!=null)highest=Math.max(highest,good.sequence);
        trial=next!=null && next.sequence>=highest && (good==null||next.sequence>good.sequence);
        active=trial?next:good==null?base:good;
        highest=Math.max(highest,active.sequence);
        Files.deleteIfExists(local("pending").toPath());
        prepared=load("ready");
        if(prepared!=null&&(prepared.sequence<=active.sequence||prepared.sequence<highest))prepared=null;
        if(prepared==null)Files.deleteIfExists(local("ready").toPath());
        Set<String> keep=new HashSet<>();
        for(Snapshot s:new Snapshot[]{active,good,prepared})if(s!=null)for(Entry e:s.files.values())keep.add(e.digest);
        File[] list=root.listFiles();
        if(list!=null)for(File f:list)if(f.getName().matches("[a-f0-9]{64}")&&!keep.contains(f.getName()))f.delete();
    }
    int build(){return base.build;}
    long version(){return active.sequence;}
    long candidateVersion(){Snapshot s=prepared!=null?prepared:candidate;return s==null?0:s.sequence;}
    InputStream open(String path)throws IOException{
        Entry e=active.files.get(path);
        if(e==null)throw new FileNotFoundException();
        return stream(e);
    }
    synchronized void confirm()throws IOException{
        if(!trial)return;
        write(local("good"),active.signed);
        trial=false;
    }
    boolean readyToInstall(){return prepared!=null;}
    synchronized void restore()throws IOException{
        Files.deleteIfExists(local("ready").toPath());
        prepared=null;
        Files.deleteIfExists(local("pending").toPath());
        Files.deleteIfExists(local("good").toPath());
        trial=false;
    }
    private boolean available(String hash){
        return active.chunks.containsKey(hash)||base.chunks.containsKey(hash)||local("b-"+hash).isFile();
    }
    synchronized long check(byte[] bytes)throws Exception{
        candidate=null;
        Snapshot s=new Snapshot(bytes,signer,base);
        require(s.build==base.build && s.sequence>=highest);
        if(s.sequence<=active.sequence)return -1;
        long total=0;
        for(Block b:s.chunks.values())if(!available(b.hash))total+=b.size;
        candidate=s;
        return total;
    }
    private byte[] block(Block b,Source remote)throws Exception{
        Block old=active.chunks.get(b.hash);
        if(old==null)old=base.chunks.get(b.hash);
        File cache=local("b-"+b.hash);
        boolean download=old==null&&!cache.isFile();
        byte[] bytes;
        if(old!=null){
            require(old.size==b.size);
            try(DataInputStream in=new DataInputStream(stream(old.file))){
                int at=0;
                while(at<old.offset){
                    long step=in.skip(old.offset-at);
                    if(step==0){require(in.read()!=-1);step=1;}
                    at+=step;
                }
                bytes=new byte[b.size];in.readFully(bytes);
            }
        }else if(download){
            try(InputStream raw=remote.open("objects/"+b.hash)){
                bytes=read(new GZIPInputStream(raw),b.size);
            }
        }else {
            try{bytes=read(new FileInputStream(cache),b.size);}
            catch(IOException e){cache.delete();throw e;}
        }
        if(bytes.length!=b.size||!hex(MessageDigest.getInstance("SHA-256").digest(bytes)).equals(b.hash)){
            cache.delete();throw new IOException("Invalid block");
        }
        if(download)write(cache,bytes);
        return bytes;
    }
    synchronized void stage(Source remote,Progress progress)throws Exception{
        prepare(remote,progress);
        activate();
    }
    synchronized void prepare(Source remote,Progress progress)throws Exception{
        Snapshot next=candidate;
        require(next!=null);
        Set<String> missing=new HashSet<>();
        long size=0,complete=0;
        for(Block b:next.chunks.values())if(!available(b.hash)){missing.add(b.hash);size+=b.size;}
        for(Entry e:next.files.values()){
            if(bundled(e))continue;
            Entry current=active.files.get(e.path);
            if(current!=null&&current.digest.equals(e.digest))continue;
            File tmp=File.createTempFile("ota",".part",root);
            try{
                MessageDigest md=MessageDigest.getInstance("SHA-256");
                try(FileOutputStream out=new FileOutputStream(tmp)){
                    for(Block b:e.blocks){
                        byte[] bytes=block(b,remote);
                        md.update(bytes);out.write(bytes);
                        if(missing.remove(b.hash))progress.report(complete+=b.size,size);
                    }
                    out.getFD().sync();
                }
                require(e.digest.equals(hex(md.digest())));
                Files.move(tmp.toPath(),local(e.digest).toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
            }finally{tmp.delete();}
        }
        // A download must never start a trial boot. Only activate on a tap.
        write(local("ready"),next.signed);
        prepared=next;
        candidate=null;
        File[] list=root.listFiles();
        if(list!=null)for(File f:list)if(f.getName().startsWith("b-")||f.getName().endsWith(".part"))f.delete();
    }
    synchronized void activate()throws IOException{
        Snapshot verified=load("ready");
        if(prepared==null||verified==null||verified.sequence!=prepared.sequence||
            verified.sequence<=active.sequence||verified.sequence<highest)throw new IOException("No verified update");
        highest=verified.sequence;
        write(local("highest"),Long.toString(highest).getBytes(StandardCharsets.US_ASCII));
        Files.move(local("ready").toPath(),local("pending").toPath(),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
        prepared=null;
    }
}
