using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

internal static class CastHost
{
    private const int Port = 47832;
    private const int MaxBody = 16 * 1024 * 1024;
    private const int FrameWindow = 96;
    private static readonly byte[] Empty = new byte[0];
    private static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    private static readonly bool HasNotebook = File.Exists(Path.Combine(Root, "notebook", "index.html"));
    private static readonly string WriteKey = Code();
    private static readonly string ReadKey = Key();
    private static readonly object Gate = new object();
    private static readonly Queue<byte[]> Frames = new Queue<byte[]>();
    private static readonly Semaphore Slots = new Semaphore(20, 20);
    private static byte[] checkpoint;
    private static int checkpointIndex;
    private static int tip;
    private static string writer;
    private static DateTime writerSeen;
    private static int frameBytes;
    private static int rejectedKeys;
    private static DateTime rejectionWindow;

    private static string Key()
    {
        var bytes = new byte[16];
        using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(bytes);
        return BitConverter.ToString(bytes).Replace("-", "").ToLowerInvariant();
    }

    private static string Code()
    {
        var bytes = new byte[4];
        using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(bytes);
        return (BitConverter.ToUInt32(bytes, 0) % 100000000).ToString("D8", CultureInfo.InvariantCulture);
    }

    private static int Main(string[] args)
    {
        Console.OutputEncoding = Encoding.UTF8;
        var loopback = Array.IndexOf(args, "--loopback") >= 0;
        var listener = new TcpListener(loopback ? IPAddress.Loopback : IPAddress.Any, Port);
        try { listener.Start(32); }
        catch (SocketException error)
        {
            Console.Error.WriteLine("无法启动投屏。请确认端口 " + Port + " 未被占用。" + error.Message);
            return 1;
        }
        var local = "http://127.0.0.1:" + Port;
        var receiver = local + "/cast/#" + ReadKey;
        Console.WriteLine("活页本+ 局域网投屏\n电脑接收：" + receiver);
        if (!loopback)
        {
            foreach (var device in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (device.OperationalStatus != OperationalStatus.Up || device.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                foreach (var ip in device.GetIPProperties().UnicastAddresses)
                    if (ip.Address.AddressFamily == AddressFamily.InterNetwork && !IPAddress.IsLoopback(ip.Address))
                        Console.WriteLine("手机或平板： http://" + ip.Address + ":" + Port + "/cast/send");
            }
        }
        Console.WriteLine("配对码：" + WriteKey + "\n结束投屏时关闭此窗口。\n本机发送测试：" + local + "/cast/send#" + WriteKey);
        if (Array.IndexOf(args, "--no-browser") < 0)
        {
            try { Process.Start(receiver); }
            catch (Exception) { Console.WriteLine("请把电脑接收地址输入浏览器。"); }
        }
        while (true)
        {
            var client = listener.AcceptTcpClient();
            if (!Slots.WaitOne(0)) { client.Close(); continue; }
            ThreadPool.QueueUserWorkItem(delegate { Handle(client); });
        }
    }

    private static void Handle(TcpClient client)
    {
        using (client)
        {
            try
            {
                client.ReceiveTimeout = 5000;
                client.SendTimeout = 10000;
                var output = client.GetStream();
                using (var input = new BufferedStream(output, 8192)) Serve(input, output);
            }
            catch (IOException) { }
            catch (InvalidDataException) { }
            catch (SocketException) { }
            finally { Slots.Release(); }
        }
    }

    private static string Line(Stream stream)
    {
        var bytes = new List<byte>();
        while (bytes.Count < 8192)
        {
            int value = stream.ReadByte();
            if (value < 0) throw new InvalidDataException();
            if (value == 13)
            {
                if (stream.ReadByte() != 10) throw new InvalidDataException();
                return Encoding.ASCII.GetString(bytes.ToArray());
            }
            if (value < 32 || value > 126) throw new InvalidDataException();
            bytes.Add((byte)value);
        }
        throw new InvalidDataException();
    }

    private static void Serve(Stream input, Stream output)
    {
        var request = Line(input).Split(' ');
        if (request.Length != 3 || !request[1].StartsWith("/", StringComparison.Ordinal)) throw new InvalidDataException();
        var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        for (int count = 0;; count++)
        {
            var header = Line(input);
            if (header.Length == 0) break;
            int colon = header.IndexOf(':');
            if (colon < 1 || count >= 48) throw new InvalidDataException();
            var name = header.Substring(0, colon);
            if (headers.ContainsKey(name)) throw new InvalidDataException();
            headers.Add(name, header.Substring(colon + 1).Trim());
        }
        var target = request[1].Split(new[] { '?' }, 2);
        var path = target[0];
        if (path == "/cast/api/variant" && request[0] == "GET")
        {
            Reply(output, HasNotebook ? "200 OK" : "404 Not Found", "text/plain", Empty);
            return;
        }
        if (path == "/cast/api/pair" && request[0] == "POST")
        {
            Reply(output, ValidPairing(headers) ? "204 No Content" : "403 Forbidden", "text/plain", Empty);
            return;
        }
        if (path == "/cast/api/ink" && request[0] == "POST")
        {
            Receive(input, output, headers);
            return;
        }
        if (request[0] != "GET") { Reply(output, "405 Method Not Allowed", "text/plain", Empty); return; }
        if (path == "/cast/api/ink")
        {
            int after;
            if (!Authorized(headers, ReadKey)) { Reply(output, "403 Forbidden", "text/plain", Empty); return; }
            if (target.Length < 2 || !int.TryParse(target[1], NumberStyles.None, CultureInfo.InvariantCulture, out after)) after = 0;
            Reply(output, "200 OK", "application/json", ReadFrames(after));
            return;
        }
        ServeFile(output, path);
    }

    private static bool Authorized(Dictionary<string, string> headers, string key)
    {
        string supplied;
        return headers.TryGetValue("X-Cast-Key", out supplied) && supplied == key;
    }

    private static bool ValidPairing(Dictionary<string, string> headers)
    {
        lock (Gate)
        {
            var now = DateTime.UtcNow;
            if (now - rejectionWindow > TimeSpan.FromSeconds(30)) { rejectionWindow = now; rejectedKeys = 0; }
            if (rejectedKeys >= 15) return false;
            if (Authorized(headers, WriteKey)) return true;
            rejectedKeys++;
            return false;
        }
    }

    private static void Receive(Stream input, Stream output, Dictionary<string, string> headers)
    {
        if (!ValidPairing(headers)) { Reply(output, "403 Forbidden", "text/plain", Empty); return; }
        string size, id, mode;
        int length;
        if (!headers.TryGetValue("Content-Length", out size) || !int.TryParse(size, NumberStyles.None, CultureInfo.InvariantCulture, out length) ||
            length < 1 || length > MaxBody || headers.ContainsKey("Transfer-Encoding") ||
            !headers.TryGetValue("X-Cast-Writer", out id) || !IsToken(id) ||
            !headers.TryGetValue("X-Cast-Mode", out mode) || (mode != "snapshot" && mode != "delta" && mode != "clear"))
        { Reply(output, "400 Bad Request", "text/plain", Empty); return; }
        var body = new byte[length];
        for (int offset = 0; offset < body.Length;)
        {
            int count = input.Read(body, offset, body.Length - offset);
            if (count == 0) throw new InvalidDataException();
            offset += count;
        }
        string status;
        lock (Gate)
        {
            var now = DateTime.UtcNow;
            if ((mode == "clear" && writer != id) ||
                (writer != null && writer != id && now - writerSeen < TimeSpan.FromSeconds(12)) ||
                (mode == "delta" && (writer != id || checkpoint == null)))
                status = "409 Conflict";
            else if (mode == "delta" && (Frames.Count >= FrameWindow || frameBytes + body.Length > MaxBody))
                status = "409 Conflict";
            else
            {
                writer = mode == "clear" ? null : id;
                writerSeen = now;
                tip++;
                if (mode == "delta") { Frames.Enqueue(body); frameBytes += body.Length; }
                else
                {
                    Frames.Clear();
                    frameBytes = 0;
                    checkpoint = mode == "clear" ? null : body;
                    checkpointIndex = tip;
                }
                status = "204 No Content";
            }
        }
        Reply(output, status, "text/plain", Empty);
    }

    private static byte[] ReadFrames(int after)
    {
        byte[] body;
        byte[][] batches;
        int basis, latest;
        lock (Gate)
        {
            var expired = writer != null && DateTime.UtcNow - writerSeen >= TimeSpan.FromSeconds(15);
            body = expired ? null : checkpoint;
            batches = expired ? new byte[0][] : Frames.ToArray();
            basis = checkpointIndex;
            latest = tip;
        }
        using (var output = new MemoryStream())
        {
            Write(output, "{\"cursor\":" + latest + ",\"idle\":" + (body == null ? "true" : "false") + ",\"batches\":[");
            bool comma = false;
            if (body != null && (after < basis || after > latest))
            {
                output.Write(body, 0, body.Length);
                comma = true;
                after = basis;
            }
            for (int index = Math.Max(0, after - basis); index < batches.Length; index++)
            {
                if (comma) output.WriteByte(44);
                var batch = batches[index];
                output.Write(batch, 0, batch.Length);
                comma = true;
            }
            Write(output, "]}");
            return output.ToArray();
        }
    }

    private static bool IsToken(string value)
    {
        if (value.Length != 32) return false;
        foreach (var ch in value) if (!Uri.IsHexDigit(ch)) return false;
        return true;
    }

    private static void ServeFile(Stream stream, string path)
    {
        if (path == "/cast/") path = "/cast/receiver.html";
        if (path == "/cast/send") path = "/cast/sender.html";
        if (path == "/cast/bridge") path = "/cast/bridge.html";
        if (path == "/" && !HasNotebook) path = "/cast/sender.html";
        if (path == "/" || path.StartsWith("/binder/", StringComparison.Ordinal) || path.StartsWith("/category/", StringComparison.Ordinal) || path.StartsWith("/document/", StringComparison.Ordinal)) path = "/index.html";
        bool cast = path.StartsWith("/cast/", StringComparison.Ordinal);
        var baseFolder = Path.Combine(Root, cast ? "cast" : "notebook");
        var relative = path.Substring(cast ? 6 : 1);
        foreach (var part in relative.Split('/'))
            if (part.Length == 0 || part == "." || part == ".." || part.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || part.Contains("\\"))
            { Reply(stream, "404 Not Found", "text/plain", Empty); return; }
        var file = Path.Combine(baseFolder, relative.Replace('/', Path.DirectorySeparatorChar));
        string mime;
        switch (Path.GetExtension(file).ToLowerInvariant())
        {
            case ".html": mime = "text/html; charset=utf-8"; break;
            case ".css": mime = "text/css; charset=utf-8"; break;
            case ".js": case ".mjs": mime = "application/javascript; charset=utf-8"; break;
            case ".json": case ".webmanifest": mime = "application/json; charset=utf-8"; break;
            case ".svg": mime = "image/svg+xml"; break;
            case ".png": mime = "image/png"; break;
            case ".jpg": case ".jpeg": mime = "image/jpeg"; break;
            case ".webp": mime = "image/webp"; break;
            case ".wasm": mime = "application/wasm"; break;
            default: mime = "application/octet-stream"; break;
        }
        if (!File.Exists(file)) { Reply(stream, "404 Not Found", "text/plain", Empty); return; }
        using (var source = File.OpenRead(file))
        {
            Head(stream, "200 OK", mime, source.Length, path.StartsWith("/assets/", StringComparison.Ordinal));
            source.CopyTo(stream);
            stream.Flush();
        }
    }

    private static void Head(Stream stream, string status, string mime, long length, bool asset)
    {
        Write(stream, "HTTP/1.1 " + status + "\r\nContent-Type: " + mime + "\r\nContent-Length: " + length +
            "\r\nConnection: close\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nCache-Control: " +
            (asset ? "public, max-age=86400" : "no-store") + "\r\n\r\n");
    }

    private static void Reply(Stream stream, string status, string mime, byte[] body)
    {
        Head(stream, status, mime, body.Length, false);
        stream.Write(body, 0, body.Length);
        stream.Flush();
    }

    private static void Write(Stream stream, string value)
    {
        var bytes = Encoding.ASCII.GetBytes(value);
        stream.Write(bytes, 0, bytes.Length);
    }
}
