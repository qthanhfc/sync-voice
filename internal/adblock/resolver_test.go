package adblock

import (
	"net"
	"net/netip"
	"slices"
	"sync/atomic"
	"testing"
	"time"

	"github.com/miekg/dns"
)

func TestLocalDNSBlocksAllowsAndPauses(t *testing.T) {
	const advertising = "ad.doubleclick.net."
	var upstreamQueries atomic.Int32
	upstream, err := listenLocal(dns.HandlerFunc(func(w dns.ResponseWriter, req *dns.Msg) {
		upstreamQueries.Add(1)
		res := new(dns.Msg)
		res.SetReply(req)
		if req.Question[0].Name == "alias.example." {
			res.Answer = append(res.Answer, &dns.CNAME{
				Hdr:    dns.RR_Header{Name: "alias.example.", Rrtype: dns.TypeCNAME, Class: dns.ClassINET},
				Target: advertising,
			})
		}
		res.Answer = append(res.Answer, &dns.A{
			Hdr: dns.RR_Header{Name: req.Question[0].Name, Rrtype: dns.TypeA, Class: dns.ClassINET, Ttl: 60},
			A:   net.IPv4(192, 0, 2, 42),
		})
		_ = w.WriteMsg(res)
	}), netip.MustParseAddrPort("127.0.0.1:0"))
	if err != nil {
		t.Fatal(err)
	}
	defer upstream.close()
	r := newResolver([]string{upstream.servers[0].PacketConn.LocalAddr().String()}, nil)
	local, err := listenLocal(r, netip.MustParseAddrPort("127.0.0.1:0"))
	if err != nil {
		t.Fatal(err)
	}
	defer local.close()
	addr := local.servers[0].PacketConn.LocalAddr().String()
	query := func(name, network string, want int) {
		t.Helper()
		msg := new(dns.Msg)
		msg.SetQuestion(name, dns.TypeA)
		client := &dns.Client{Net: network, Timeout: 2 * time.Second}
		res, _, err := client.Exchange(msg, addr)
		if err != nil {
			t.Fatal(err)
		}
		if res.Rcode != want {
			t.Fatalf("%s via %s returned %d, want %d", name, network, res.Rcode, want)
		}
	}
	query("AD.DOUBLECLICK.NET.", "udp", dns.RcodeNameError)
	query(advertising, "tcp", dns.RcodeNameError)
	if upstreamQueries.Load() != 0 {
		t.Fatal("blocked names were forwarded")
	}
	query("example.com.", "udp", dns.RcodeSuccess)
	query("alias.example.", "udp", dns.RcodeNameError)
	r.setPolicy([]string{"doubleclick.net"}, time.Time{})
	query(advertising, "udp", dns.RcodeSuccess)
	query("alias.example.", "tcp", dns.RcodeSuccess)
	r.setPolicy([]string{"notdoubleclick.net"}, time.Now().Add(time.Minute))
	query(advertising, "tcp", dns.RcodeSuccess)
	r.setPolicy([]string{"notdoubleclick.net"}, time.Now().Add(-time.Second))
	query(advertising, "udp", dns.RcodeNameError)
	if count := r.blockedQueries.Load(); count != 4 {
		t.Fatalf("blocked %d advertising queries, want 4", count)
	}
}

func TestAllowlistInput(t *testing.T) {
	names, err := ParseAllowlist(" Example.COM.\r\n\nshop.example.com\nexample.com\n")
	if err != nil || !slices.Equal(names, []string{"example.com", "shop.example.com"}) {
		t.Fatalf("invalid normalization: %q %v", names, err)
	}
	for _, text := range []string{"https://example.com", "127.0.0.1", "example..com", "example.com/path"} {
		if _, err := ParseAllowlist(text); err == nil {
			t.Fatalf("accepted invalid entry %q", text)
		}
	}
}
