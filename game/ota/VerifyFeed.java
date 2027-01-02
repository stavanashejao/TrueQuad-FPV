package games.apexfpv.valleys;

import java.io.*;
import java.nio.file.*;
import java.util.*;

// Exercise the same storage, block reuse, signature verification and restart
// paths as the installed app. No Android SDK or devices are needed here.
public final class VerifyFeed {
    private final Path base, target, feed;
    private final Set<String> files = new TreeSet<>();
    private long transfer;

    VerifyFeed(Path base, Path target, Path feed) throws IOException {
        this.base = base;
        this.target = target;
        this.feed = feed;
        try (var paths = Files.walk(target)) {
            paths.filter(Files::isRegularFile)
                .map(target::relativize).map(Path::toString)
                .filter(name -> !name.equals("sw.js") && !name.startsWith("map-packs/")).forEach(files::add);
        }
        if (!files.contains("index.html")) throw new IOException("No target game");
    }

    private Updates boot(Path data) throws Exception {
        return new Updates(data.toFile(), name -> Files.newInputStream(base.resolve(name)));
    }

    private Updates apply(Path data, Path index, Path blocks) throws Exception {
        Updates app = boot(data);
        byte[] signed = Files.readAllBytes(index);
        long n = app.check(signed);
        if (n < 0) return app;
        long pack = app.candidateVersion();
        transfer += signed.length;
        app.stage(name -> {
            Path block = blocks.resolve(name);
            transfer += Files.size(block);
            return Files.newInputStream(block);
        }, (loaded, total) -> {});
        Updates trial = boot(data);
        if (trial.version() != pack) throw new IOException("Trial failed " + index);
        trial.confirm();
        Updates installed = boot(data);
        if (installed.version() != pack || installed.check(signed) != -1)
            throw new IOException("Repeat check failed " + index);
        return installed;
    }

    private void test(Path prior, Path priorBlocks) throws Exception {
        Path data = Files.createTempDirectory("truequad-update-");
        try {
            Updates start = prior == null ? boot(data) : apply(data, prior, priorBlocks);
            transfer = 0;
            Path idx = feed.resolve(start.build() + ".idx");
            Updates game = Files.exists(idx) ? apply(data, idx, feed) : start;
            for (String file : files) {
                try (InputStream in = game.open(file)) {
                    if (!Arrays.equals(in.readAllBytes(), Files.readAllBytes(target.resolve(file))))
                        throw new IOException("Different asset " + file);
                }
            }
            System.out.printf("Build %d, pack %d -> %d, %d files matched, %d transfer bytes%n",
                              start.build(), start.version(), game.version(), files.size(), transfer);
        } finally {
            try (var paths = Files.walk(data)) {
                for (Path p : paths.sorted(Comparator.reverseOrder()).toList()) Files.delete(p);
            }
        }
    }

    public static void main(String[] args) throws Exception {
        VerifyFeed test = new VerifyFeed(Path.of(args[0]), Path.of(args[1]), Path.of(args[2]));
        test.test(null, null);
        for (int i = 4; i < args.length; i++) test.test(Path.of(args[i]), Path.of(args[3]));
    }
}
